/** Lingue supportate (UI + prompt). */
export const SUPPORTED_LOCALES = ["en", "it", "es"] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const FALLBACK_LOCALE: AppLocale = "en";

export const LOCALE_STORAGE_KEY = "norya_locale";

export function isAppLocale(s: string): s is AppLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(s);
}

/** Normalizza tag BCP-47 (es. it-IT → it). */
export function normalizeLocale(raw: string | null | undefined): AppLocale {
  if (!raw || typeof raw !== "string") return FALLBACK_LOCALE;
  const base = raw.trim().split(/[-_]/)[0]?.toLowerCase() ?? "";
  if (isAppLocale(base)) return base;
  return FALLBACK_LOCALE;
}

/** Da navigator.language o Accept-Language. */
export function browserDefaultLocale(): AppLocale {
  if (typeof navigator === "undefined") return FALLBACK_LOCALE;
  return normalizeLocale(navigator.language);
}
