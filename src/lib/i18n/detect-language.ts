import { francAll } from "franc";

import { SUPPORTED_LOCALES, type AppLocale } from "./config";
import { EN_HINTS, LOCALE_HINTS, MIX_EN, MIX_IT } from "./locale-hint-words";

const ISO639_3_TO_APP: Record<string, AppLocale> = {
  eng: "en",
  ita: "it",
  spa: "es",
  por: "pt",
  deu: "de",
  fra: "fr",
};

const FRANC_ONLY = ["eng", "ita", "spa", "por", "deu", "fra"] as const;

const MIN_CONFIDENCE = 0.85;
const MIN_MARGIN = 0.25;
const MIN_WORDS = 3;

const BLACKLIST_PHRASES = new Set([
  "ok thanks",
  "thank you",
  "thank u",
  "yes thanks",
  "no thanks",
  "login error",
  "reset password",
  "api key",
  "hi there",
  "hey there",
]);

const BLACKLIST_SINGLE_WORDS = new Set([
  "ok",
  "okay",
  "yes",
  "no",
  "thanks",
  "thank",
  "thx",
  "hola",
  "ciao",
  "hi",
  "hey",
  "hello",
  "bye",
  "please",
  "si",
  "sí",
  "gracias",
  "merci",
  "danke",
  "ja",
  "nein",
  "oui",
  "non",
]);

function normalizePhrase(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function preprocessForDetection(raw: string): string {
  let s = raw.trim();
  s = s.replace(/https?:\/\/[^\s]+/gi, " ");
  s = s.replace(/\bwww\.[^\s]+/gi, " ");
  s = s.replace(/\d+/g, " ");
  s = s.replace(/[^\p{L}\s]+/gu, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

function wordsFromPreprocessed(pre: string): string[] {
  return pre.toLowerCase().split(/\s+/).filter(Boolean);
}

function englishHintCount(words: readonly string[]): number {
  let n = 0;
  for (const w of words) {
    if (EN_HINTS.has(w)) n++;
  }
  return n;
}

function isLikelyMixedItalianEnglish(words: readonly string[]): boolean {
  let it = false;
  let en = false;
  for (const w of words) {
    if (MIX_IT.has(w)) it = true;
    if (MIX_EN.has(w)) en = true;
    if (it && en) return true;
  }
  return false;
}

function isBlacklisted(raw: string): boolean {
  const n = normalizePhrase(raw);
  if (!n) return true;
  if (BLACKLIST_PHRASES.has(n)) return true;
  const words = n.split(" ").filter(Boolean);
  if (words.length === 1) {
    const w = words[0]!.replace(/[!?.…,:;]+$/gu, "").trim();
    if (BLACKLIST_SINGLE_WORDS.has(w)) return true;
    return true;
  }
  return false;
}

type Ranked = { iso3: string; confidence: number };

function rankSupportedLanguages(preprocessed: string): Ranked[] {
  const tuples = francAll(preprocessed, {
    only: [...FRANC_ONLY],
    minLength: 10,
  });
  const ranked: Ranked[] = [];
  for (const [iso3, score] of tuples) {
    if (iso3 === "und" || !ISO639_3_TO_APP[iso3]) continue;
    ranked.push({ iso3, confidence: score });
  }
  ranked.sort((a, b) => b.confidence - a.confidence);
  return ranked;
}

/**
 * franc confonde spesso EN con FR/PT su frasi corte; se il margine top1–top2 fallisce
 * ma `eng` resta sopra soglia e il testo ha abbastanza segnali inglesi, restituiamo `en`.
 */
function tryEnglishFallback(
  ranked: Ranked[],
  words: readonly string[],
  margin: number,
): AppLocale | null {
  if (margin >= MIN_MARGIN) return null;
  const eng = ranked.find((r) => r.iso3 === "eng");
  if (!eng || eng.confidence < 0.5) return null;
  if (words.length < 3) return null;
  /** Su 3 parole (es. «yes my relation») franc mette spesso fra > eng: bastano 3 hint. */
  const minHints = words.length >= 4 ? 4 : 3;
  if (englishHintCount(words) < minHints) return null;
  return "en";
}

/** fra/spa/por/ita spesso vicine: margine < soglia ma top1 ancora forte → accettiamo top1. */
const ROMANCE_ISO3 = new Set(["fra", "spa", "por", "ita"]);

function pickLocaleAmongHits(ranked: Ranked[], hits: AppLocale[]): AppLocale | null {
  let best: AppLocale | null = null;
  let bestConf = -1;
  for (const r of ranked) {
    const loc = ISO639_3_TO_APP[r.iso3];
    if (!loc || !hits.includes(loc)) continue;
    if (r.confidence > bestConf) {
      bestConf = r.confidence;
      best = loc;
    }
  }
  return best;
}

/** 3+ parole e ogni parola è nel dizionario hint di una lingua → quella lingua; se più lingue, spareggio franc. */
function tryPhraseMonolingualAllHints(words: readonly string[], pre: string): AppLocale | null {
  if (words.length < MIN_WORDS) return null;
  const hits = SUPPORTED_LOCALES.filter((loc) =>
    words.every((w) => LOCALE_HINTS[loc].has(w)),
  );
  if (hits.length === 0) return null;
  if (hits.length === 1) return hits[0];
  const ranked = rankSupportedLanguages(pre);
  return pickLocaleAmongHits(ranked, hits);
}

function acceptRomanceCloseCall(
  top1: Ranked,
  top2: Ranked | undefined,
  margin: number,
): AppLocale | null {
  if (margin >= MIN_MARGIN || !top2) return null;
  if (top1.confidence < MIN_CONFIDENCE) return null;
  if (!ROMANCE_ISO3.has(top1.iso3) || !ROMANCE_ISO3.has(top2.iso3)) return null;
  return ISO639_3_TO_APP[top1.iso3] ?? null;
}

export function detectLocaleFromUserText(text: string): AppLocale | null {
  const raw = text.trim();
  if (!raw) return null;
  if (isBlacklisted(raw)) return null;

  const pre = preprocessForDetection(raw);
  if (pre.length < 10) return null;

  const words = wordsFromPreprocessed(pre);
  if (words.length < MIN_WORDS) return null;
  if (isLikelyMixedItalianEnglish(words)) return null;

  const allSameLang = tryPhraseMonolingualAllHints(words, pre);
  if (allSameLang) return allSameLang;

  const ranked = rankSupportedLanguages(pre);
  if (ranked.length === 0) return null;

  const top1 = ranked[0]!;
  const top2 = ranked[1];
  const c1 = top1.confidence;
  const c2 = top2?.confidence ?? 0;
  const margin = top2 ? c1 - c2 : c1;

  const fallbackEn = tryEnglishFallback(ranked, words, margin);
  if (fallbackEn) return fallbackEn;

  const romance = acceptRomanceCloseCall(top1, top2, margin);
  if (romance) return romance;

  if (c1 < MIN_CONFIDENCE) return null;
  if (margin < MIN_MARGIN) return null;

  return ISO639_3_TO_APP[top1.iso3] ?? null;
}
