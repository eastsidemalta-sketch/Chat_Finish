import type { AppLocale } from "@/lib/i18n/config";
import {
  collectWrongCardNameLabels,
  tarotDisplayNameForSlug,
} from "@/lib/tarotCardLocaleNames";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Se il modello nomina un altro Arcano Maggiore rispetto alla carta mostrata,
 * sostituisce quei nomi con il nome canonico della carta estratta nella lingua
 * della risposta. Usa tutte le varianti it/en/es/pt/fr/de (+ alias) come “nome sbagliato”.
 */
export function enforceDrawnCardNameInReply(
  reply: string,
  correctSlug: string,
  responseLocale: AppLocale,
): string {
  const correct = tarotDisplayNameForSlug(correctSlug, responseLocale);
  const wrongLabels = collectWrongCardNameLabels(correctSlug);
  wrongLabels.delete(correct);

  const sorted = [...wrongLabels].sort((a, b) => b.length - a.length);
  let out = reply;
  for (const wrong of sorted) {
    if (!wrong.trim()) continue;
    const re = new RegExp(escapeRegex(wrong), "gi");
    out = out.replace(re, correct);
  }
  return out;
}
