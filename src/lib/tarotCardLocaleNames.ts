import { FALLBACK_LOCALE, normalizeLocale } from "@/lib/i18n/config";

/**
 * Lingue per cui abbiamo il nome canonico di ogni Arcano (matching + enforcement).
 * `AppLocale` include en/it/es/pt/de/fr; i nomi per carta servono a UI, prompt e enforcement.
 */
export const CARD_NAME_LOCALES = [
  "it",
  "en",
  "es",
  "pt",
  "fr",
  "de",
] as const;
export type CardNameLocale = (typeof CARD_NAME_LOCALES)[number];

/** Slug interni allineati a `TAROT_DECK_FILES` in `api/chat/route.ts`. */
const NAMES: Record<string, Record<CardNameLocale, string>> = {
  "the-fool": {
    it: "Il Matto",
    en: "The Fool",
    es: "El Loco",
    pt: "O Louco",
    fr: "Le Mat",
    de: "Der Narr",
  },
  "the-magician": {
    it: "Il Mago",
    en: "The Magician",
    es: "El Mago",
    pt: "O Mago",
    fr: "Le Bateleur",
    de: "Der Magier",
  },
  "the-high-priestess": {
    it: "La Papessa",
    en: "The High Priestess",
    es: "La Sacerdotisa",
    pt: "A Sacerdotisa",
    fr: "La Papesse",
    de: "Die Höhepriesterin",
  },
  "the-empress": {
    it: "L'Imperatrice",
    en: "The Empress",
    es: "La Emperatriz",
    pt: "A Imperatriz",
    fr: "L'Impératrice",
    de: "Die Herrscherin",
  },
  "the-emperor": {
    it: "L'Imperatore",
    en: "The Emperor",
    es: "El Emperador",
    pt: "O Imperador",
    fr: "L'Empereur",
    de: "Der Herrscher",
  },
  "the-hierophant": {
    it: "Il Papa",
    en: "The Hierophant",
    es: "El Hierofante",
    pt: "O Hierofante",
    fr: "Le Pape",
    de: "Der Hierophant",
  },
  "the-lovers": {
    it: "Gli Amanti",
    en: "The Lovers",
    es: "Los Enamorados",
    pt: "Os Enamorados",
    fr: "L'Amoureux",
    de: "Die Liebenden",
  },
  "the-chariot": {
    it: "Il Carro",
    en: "The Chariot",
    es: "El Carro",
    pt: "O Carro",
    fr: "Le Chariot",
    de: "Der Wagen",
  },
  strength: {
    it: "La Forza",
    en: "Strength",
    es: "La Fuerza",
    pt: "A Força",
    fr: "La Force",
    de: "Die Kraft",
  },
  "the-hermit": {
    it: "L'Eremita",
    en: "The Hermit",
    es: "El Ermitaño",
    pt: "O Eremita",
    fr: "L'Hermite",
    de: "Der Einsiedler",
  },
  "wheel-of-fortune": {
    it: "La Ruota della Fortuna",
    en: "Wheel of Fortune",
    es: "La Rueda de la Fortuna",
    pt: "A Roda da Fortuna",
    fr: "La Roue de Fortune",
    de: "Das Rad des Schicksals",
  },
  justice: {
    it: "La Giustizia",
    en: "Justice",
    es: "La Justicia",
    pt: "A Justiça",
    fr: "La Justice",
    de: "Die Gerechtigkeit",
  },
  "the-hanged-man": {
    it: "L'Appeso",
    en: "The Hanged Man",
    es: "El Colgado",
    pt: "O Enforcado",
    fr: "Le Pendu",
    de: "Der Gehängte",
  },
  death: {
    it: "La Morte",
    en: "Death",
    es: "La Muerte",
    pt: "A Morte",
    fr: "La Mort",
    de: "Der Tod",
  },
  temperance: {
    it: "La Temperanza",
    en: "Temperance",
    es: "La Templanza",
    pt: "A Temperança",
    fr: "Tempérance",
    de: "Die Mäßigkeit",
  },
  "the-devil": {
    it: "Il Diavolo",
    en: "The Devil",
    es: "El Diablo",
    pt: "O Diablo",
    fr: "Le Diable",
    de: "Der Teufel",
  },
  "the-tower": {
    it: "La Torre",
    en: "The Tower",
    es: "La Torre",
    pt: "A Torre",
    fr: "La Maison Dieu",
    de: "Der Turm",
  },
  "the-star": {
    it: "La Stella",
    en: "The Star",
    es: "La Estrella",
    pt: "A Estrela",
    fr: "L'Étoile",
    de: "Der Stern",
  },
  "the-moon": {
    it: "La Luna",
    en: "The Moon",
    es: "La Luna",
    pt: "A Lua",
    fr: "La Lune",
    de: "Der Mond",
  },
  "the-sun": {
    it: "Il Sole",
    en: "The Sun",
    es: "El Sol",
    pt: "O Sol",
    fr: "Le Soleil",
    de: "Die Sonne",
  },
  judgement: {
    it: "Il Giudizio",
    en: "Judgement",
    es: "El Juicio",
    pt: "O Julgamento",
    fr: "Le Jugement",
    de: "Das Gericht",
  },
  "the-world": {
    it: "Il Mondo",
    en: "The World",
    es: "El Mundo",
    pt: "O Mundo",
    fr: "Le Monde",
    de: "Die Welt",
  },
};

/** Varianti aggiuntive usate spesso in letteratura / modelli (stesso arcano). */
const EXTRA_ALIASES_BY_SLUG: Record<string, readonly string[]> = {
  "the-tower": ["La Tour"],
  judgement: ["Judgment"],
};

/** Slug dei 22 Arcani Maggiori (allineati al mazzo in chat). */
export const MAJOR_ARCANA_SLUGS: readonly string[] = Object.keys(NAMES);

/** Tutte le stringhe “nome carta” per uno slug (6 lingue + alias). */
export function allCardLabelStringsForSlug(slug: string): string[] {
  const row = NAMES[slug];
  if (!row) return [];
  const fromLocales = CARD_NAME_LOCALES.map((loc) => row[loc]);
  const extras = EXTRA_ALIASES_BY_SLUG[slug] ?? [];
  return [...fromLocales, ...extras];
}

/**
 * Nome da mostrare nel prompt/UI per la lingua risposta (`AppLocale`).
 */
export function tarotDisplayNameForSlug(
  slug: string,
  locale: string | undefined,
): string {
  const L = normalizeLocale(locale ?? "");
  const row = NAMES[slug];
  if (!row) return slug;
  return row[L] ?? row[FALLBACK_LOCALE];
}

/**
 * Etichette da considerare “altri arcani” quando si normalizza il testo
 * (tutte le lingue + alias, tranne la carta corretta).
 */
export function collectWrongCardNameLabels(correctSlug: string): Set<string> {
  const out = new Set<string>();
  for (const slug of MAJOR_ARCANA_SLUGS) {
    if (slug === correctSlug) continue;
    for (const s of allCardLabelStringsForSlug(slug)) {
      if (s.trim()) out.add(s);
    }
  }
  return out;
}

/** Tutti i nomi canonici unici (6 lingue + alias), dal più lungo al più corto — utile per regex mirate. */
export function allUniqueCardDisplayNames(): string[] {
  const s = new Set<string>();
  for (const slug of MAJOR_ARCANA_SLUGS) {
    for (const x of allCardLabelStringsForSlug(slug)) {
      if (x.trim()) s.add(x);
    }
  }
  return [...s].sort((a, b) => b.length - a.length);
}
