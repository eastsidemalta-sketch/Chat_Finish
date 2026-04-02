import type { AppLocale } from "@/lib/i18n/config";
import {
  FALLBACK_LOCALE,
  isAppLocale,
  normalizeLocale,
} from "@/lib/i18n/config";

/**
 * Sceglie la lingua per `/api/chat/intro-welcome`: il body può ancora avere `en`
 * al primo render; usiamo navigator inviato dal client e Accept-Language.
 */
export function resolveIntroWelcomeLocale(
  bodyLocale: unknown,
  browserLanguage: unknown,
  acceptLanguageHeader: string | null,
): AppLocale {
  let locale: AppLocale =
    typeof bodyLocale === "string" ? normalizeLocale(bodyLocale) : FALLBACK_LOCALE;

  const fromNavigator =
    typeof browserLanguage === "string" && browserLanguage.trim()
      ? normalizeLocale(browserLanguage)
      : null;

  if (fromNavigator && fromNavigator !== FALLBACK_LOCALE && locale === FALLBACK_LOCALE) {
    locale = fromNavigator;
  }
  if (fromNavigator === "it" && locale === "en") {
    locale = "it";
  }

  if (acceptLanguageHeader) {
    const fromAccept = firstSupportedLocaleFromAcceptLanguage(acceptLanguageHeader);
    if (fromAccept) {
      if (locale === FALLBACK_LOCALE && fromAccept !== FALLBACK_LOCALE) {
        locale = fromAccept;
      }
      if (fromAccept === "it" && locale === "en") {
        locale = "it";
      }
    }
  }

  return locale;
}

function firstSupportedLocaleFromAcceptLanguage(header: string): AppLocale | null {
  const parts = header.split(",").map((p) => p.trim().split(";")[0]?.trim().toLowerCase() ?? "");
  for (const p of parts) {
    if (!p) continue;
    const base = p.split(/[-_]/)[0] ?? "";
    if (isAppLocale(base)) return base;
  }
  return null;
}
