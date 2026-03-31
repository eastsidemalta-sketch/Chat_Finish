import type { AppLocale } from "./config";
import { FALLBACK_LOCALE, normalizeLocale } from "./config";

/** Blocco aggiunto in coda al system prompt chat / post-name (lingua risposta modello). */
export function getResponseLanguageBlock(locale: string | undefined): string {
  const L = normalizeLocale(locale ?? "");
  const blocks: Record<AppLocale, string> = {
    en: `LANGUAGE (mandatory): Write every assistant reply in English only. Match the user's emotional tone; do not switch language unless the user clearly mixes languages on purpose.`,
    it: `LINGUA (obbligatorio): Scrivi ogni risposta dell'assistente solo in italiano. Mantieni il tono empatico; non cambiare lingua a meno che l'utente non mescoli le lingue in modo evidente.`,
    es: `IDIOMA (obligatorio): Escribe cada respuesta del asistente solo en español. Mantén el tono empático; no cambies de idioma salvo que el usuario mezcle idiomas de forma clara.`,
  };
  return blocks[L] ?? blocks[FALLBACK_LOCALE];
}
