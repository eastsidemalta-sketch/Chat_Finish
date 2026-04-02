import type { AppLocale } from "./config";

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
 * Ritorna null se troppo corto o ambiguo.
 */
export function detectLocaleFromUserText(text: string): AppLocale | null {
  const t = text.trim();
  if (t.length < 12) return null;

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
