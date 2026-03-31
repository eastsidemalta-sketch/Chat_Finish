import type { AppLocale } from "./config";

/**
 * Segnali leggeri per override lingua (no dipendenze esterne).
 * Spagnolo: lista ampia (trabajo, saber, gustaría…) perché molte frasi non usano
 * solo qué/cómo; altrimenti resta 0 match e si resta sulla locale precedente.
 */
const PATTERNS: Record<AppLocale, RegExp> = {
  it: /\b(che|come|sono|questo|questa|cosa|perché|perchè|molto|anche|dove|quando|non|una|ho|mi|ti|piace|stesso|stessa|sempre|ancora|oggi|ieri|così|cosi|essere|avere|fare|solo|tutto|tutta|bene|male|grazie|prego|capisco|capito)\b/gi,
  es: /\b(qué|cómo|como|estoy|está|están|esta|este|estos|estas|para|donde|dónde|cuando|cuándo|muy|también|tambien|algo|pero|una|uno|unos|unas|los|las|el|la|hay|trabajo|trabajos|trabajar|saber|sabes|gustaría|gustaria|gusta|gustan|quiero|quieres|quiere|querer|gracias|hola|porque|mucho|más|mas|nada|creo|puedo|puede|podría|podria|verdad|soy|eres|son|tengo|tiene|tienes|hacer|hecho|tiempo|vida|amor|bueno|buena|días|dias|ahora|vez|veces|quién|quien|cuál|cual|favor|sí|si|me|te|se|nos|les|mi|tu|su)\b/gi,
  en: /\b(the|what|how|when|where|this|that|with|from|have|been|would|could|about|please|thanks|thank|really|something|anything|because|before|after|still|always|never|should|might|know|think|feel|want|need|going|being|here|there|which|while|these|those|tell|said|ask|asking)\b/gi,
};

/**
 * Stima lingua dal testo (override “intelligente” leggero, senza dipendenze).
 * Ritorna null se troppo corto o ambiguo.
 */
export function detectLocaleFromUserText(text: string): AppLocale | null {
  const t = text.trim();
  if (t.length < 12) return null;

  const scores: Record<AppLocale, number> = { en: 0, it: 0, es: 0 };
  (Object.keys(PATTERNS) as AppLocale[]).forEach((lang) => {
    const m = t.match(PATTERNS[lang]);
    scores[lang] = m?.length ?? 0;
  });

  const max = Math.max(scores.en, scores.it, scores.es);
  if (max < 2) return null;

  const winners = (Object.keys(scores) as AppLocale[]).filter(
    (k) => scores[k] === max,
  );
  if (winners.length !== 1) return null;
  return winners[0]!;
}
