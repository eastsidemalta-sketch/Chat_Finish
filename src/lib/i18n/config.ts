/** Lingue supportate (UI + prompt). */
export const SUPPORTED_LOCALES = ["en", "it", "es", "pt", "de", "fr"] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const FALLBACK_LOCALE: AppLocale = "en";

export const LOCALE_STORAGE_KEY = "norya_locale";

/** Lettura sincrona da localStorage (solo client). `null` = chiave assente / vuota. */
export function readStoredLocaleSync(): AppLocale | null {
  if (typeof window === "undefined") return null;
  try {
    const s = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (s == null || !String(s).trim()) return null;
    return normalizeLocale(s);
  } catch {
    return null;
  }
}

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

/**
 * True se tra le lingue del browser c’è l’italiano (es. `["en-US","it-IT"]`).
 * Utile quando `navigator.language` è ancora `en` ma l’utente ha l’italiano in lista.
 */
export function browserListsItalian(): boolean {
  if (typeof navigator === "undefined") return false;
  const langs =
    navigator.languages && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
  return langs.some((l) => l.toLowerCase().startsWith("it"));
}
