import type { AppLocale } from "./config";

/**
 * Quando il testo è “rilevante” per considerare un cambio lingua (UI + richiesta API):
 * - Interiezioni / conferme da una sola parola (yes, hola, ok, …) → mai switch.
 * - Frasi troppo corte o senza abbastanza contenuto → mai switch.
 * - Altrimenti si applicano le regex sotto (punteggio, pareggi).
 */
const MIN_CHARS_FOR_SHORT_MESSAGE = 22;
const MIN_WORDS_FOR_SUBSTANTIVE = 3;
const MIN_CHARS_WITH_ENOUGH_WORDS = 10;

/** Una sola parola (normalizzata) che non basta mai a voler cambiare lingua. */
const TRIVIAL_SINGLE_WORDS = new Set([
  "yes",
  "no",
  "ok",
  "okay",
  "yep",
  "nope",
  "hola",
  "hi",
  "hey",
  "hello",
  "ciao",
  "bye",
  "thanks",
  "thx",
  "please",
  "sí",
  "si",
  "gracias",
  "merci",
  "danke",
  "hallo",
  "salut",
  "coucou",
  "obrigado",
  "obrigada",
  "vale",
  "bueno",
  "claro",
  "oui",
  "non",
  "ja",
  "nein",
]);

/** Frasi intere ancora troppo ambigue / da saluto (non contenuto). */
const TRIVIAL_PHRASES = new Set([
  "thank you",
  "thank u",
  "hi there",
  "hey there",
  "ok thanks",
  "yes thanks",
  "no thanks",
  "you're welcome",
  "youre welcome",
  "de nada",
  "por favor",
  "per favore",
]);

function stripTrailingPunctuation(word: string): string {
  return word.replace(/[!?.…,:;]+$/gu, "").trim();
}

function isTrivialForLanguageSwitch(t: string): boolean {
  const lower = t.trim().toLowerCase().replace(/\s+/g, " ");
  if (!lower) return true;
  if (TRIVIAL_PHRASES.has(lower)) return true;
  const words = lower.split(" ").filter(Boolean);
  if (words.length === 1) {
    const w = stripTrailingPunctuation(words[0]!);
    return TRIVIAL_SINGLE_WORDS.has(w);
  }
  return false;
}

/** Contenuto minimo: no switch su “yes”, “hola”, o due parole corte casuali. */
function isSubstantiveEnoughForLanguageSwitch(t: string): boolean {
  const trimmed = t.trim();
  if (trimmed.length < MIN_CHARS_WITH_ENOUGH_WORDS) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= MIN_WORDS_FOR_SUBSTANTIVE && trimmed.length >= MIN_CHARS_WITH_ENOUGH_WORDS) {
    return true;
  }
  if (trimmed.length >= MIN_CHARS_FOR_SHORT_MESSAGE) return true;
  return false;
}

/**
 * Segnali leggeri per override lingua (no dipendenze esterne).
 *
 * Italiano: articoli / pronomi / congiunzioni molto frequenti (la, le, se, me…)
 * così le frasi italiane non perdono contro lo spagnolo.
 *
 * Spagnolo: niente token identici all’italiano (una, la, mi, me, te, se, tu, su,
 * solo…) — altrimenti le frasi in italiano accumulano match spagnoli falsi.
 * Usare sí (accentato) per “sì”, non si. Aggiunto es (verbo ser) perché prima mancava.
 */
const PATTERNS: Record<AppLocale, RegExp> = {
  it: /\b(che|come|sono|questo|questa|queste|cosa|perché|perchè|molto|anche|dove|quando|non|una|ho|mi|ti|si|piace|stesso|stessa|sempre|ancora|oggi|ieri|così|cosi|essere|avere|fare|solo|tutto|tutta|bene|male|grazie|prego|capisco|capito|scelta|scelto|andare|pensione|pensionamento|lavoro|lavorare|magari|proprio|quindi|dunque|devo|devi|posso|voglio|vorrei|stiamo|stanno|bisogno|bisogna|famiglia|figlio|figlia|genitori|consiglio|la|le|lo|gli|il|della|dello|dei|delle|nel|nella|sul|sulla|tu|me|te|se|ci|vi|su|sarebbe|stato|stata|stati|troppo|più|piu|prima|dopo|nessuno|nessuna|altro|altri|quello|quella|qualcosa|invece|poi|forse|già|gia|c'è)\b/gi,
  es: /\b(qué|cómo|como|estoy|está|están|esta|este|estos|estas|es|para|donde|dónde|cuando|cuándo|muy|también|tambien|algo|pero|los|las|el|hay|trabajo|trabajos|trabajar|saber|sabes|gustaría|gustaria|gusta|gustan|quiero|quieres|quiere|querer|gracias|hola|porque|mucho|más|mas|nada|creo|puedo|puede|puedes|podría|podria|verdad|soy|eres|son|tengo|tiene|tienes|hacer|hecho|tiempo|vida|amor|bueno|buena|días|dias|ahora|vez|veces|quién|quien|cuál|cual|favor|sí|nos|les)\b/gi,
  en: /\b(the|what|how|when|where|this|that|with|from|have|been|would|could|about|please|thanks|thank|really|something|anything|because|before|after|still|always|never|should|might|know|think|feel|want|need|going|being|here|there|which|while|these|those|tell|said|ask|asking)\b/gi,
  pt: /\b(que|como|não|uma|está|estão|você|tu|com|para|por|muito|também|isso|mas|quando|onde|sobre|agora|aqui|hoje|sempre|nunca|algo|nada|tudo|bem|mal|obrigado|obrigada|porque|então|assim|tenho|temos|estou|sou|ser|estar|fazer|vida|amor|trabalho|casa|gente|coisa|dizer|saber|querer|poder|deve|seja|seu|sua|meu|minha|nos|lhe|lhes|pelo|pela|pelos|pelas|neste|nesta|disso|disto)\b/gi,
  de: /\b(der|die|das|und|nicht|ich|ist|bin|sind|wie|auch|noch|nur|mir|mich|dir|dich|sich|haben|hatte|kann|könnte|würde|wenn|dann|aber|oder|schon|immer|noch|hier|dort|heute|jetzt|etwas|nichts|alles|gut|sehr|danke|bitte|weil|dass|denn|mein|meine|sein|seine|ihr|ihre|uns|euch|ihnen|über|unter|nach|vor|bei|mit|aus|von|zum|zur)\b/gi,
  fr: /\b(le|la|les|une|un|des|est|sont|pas|avec|pour|dans|sur|que|qui|quoi|comment|très|aussi|bien|mal|merci|bonjour|salut|parce|donc|mais|alors|comme|tout|toute|rien|chose|être|avoir|faire|peut|doit|vous|nous|leur|mon|ma|mes|ton|ta|tes|son|sa|ses|chez|plus|moins|encore|jamais|toujours|quelque|quelques|aujourd'hui|maintenant)\b/gi,
};

/**
 * Stima lingua dal testo (override “intelligente” leggero, senza dipendenze).
 * Ritorna null se troppo corto, non rilevante, solo interiezione, o ambiguo.
 */
export function detectLocaleFromUserText(text: string): AppLocale | null {
  const t = text.trim();
  if (isTrivialForLanguageSwitch(t)) return null;
  if (!isSubstantiveEnoughForLanguageSwitch(t)) return null;

  const scores: Record<AppLocale, number> = {
    en: 0,
    it: 0,
    es: 0,
    pt: 0,
    de: 0,
    fr: 0,
  };
  (Object.keys(PATTERNS) as AppLocale[]).forEach((lang) => {
    const m = t.match(PATTERNS[lang]);
    scores[lang] = m?.length ?? 0;
  });

  const max = Math.max(
    scores.en,
    scores.it,
    scores.es,
    scores.pt,
    scores.de,
    scores.fr,
  );
  if (max < 2) return null;

  const winners = (Object.keys(scores) as AppLocale[]).filter(
    (k) => scores[k] === max,
  );
  if (winners.length !== 1) return null;
  return winners[0]!;
}
