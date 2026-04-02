/**
 * Logica allineata a `src/app/api/chat/route.ts` per sapere se in questo turno
 * verrà generata una carta (solo utenti autenticati).
 * Sul client `topic` di solito viene da `detectTopic` soltanto (niente semantic).
 */

export function detectTopic(message: string): string | null {
  const t = message.toLowerCase();
  if (/\b(love|amore|romance|amor|relationship|partner|heart|cuore)\b/i.test(t)) {
    return "love";
  }
  if (/\b(work|job|lavoro|trabajo|career|office|boss)\b/i.test(t)) {
    return "work";
  }
  if (/\b(family|famiglia|familia|parent|mother|father)\b/i.test(t)) {
    return "family";
  }
  if (/\b(money|finance|soldi|dinero)\b/i.test(t)) {
    return "money";
  }
  if (/\b(life|vita|path|destino|everything)\b/i.test(t)) {
    return "life";
  }
  return null;
}

export function detectTimeframe(message: string): string | null {
  const t = message.toLowerCase();
  if (
    /\b(past|passato|pasado|before|earlier|was|were|childhood)\b/i.test(message)
  ) {
    return "past";
  }
  if (/\b(present|now|oggi|hoy|currently|today)\b/i.test(t)) {
    return "present";
  }
  if (/\b(future|futuro|will|ahead|tomorrow|mañana|domani)\b/i.test(t)) {
    return "future";
  }
  return null;
}

export type ChatSyncPayload = {
  cardsShown: number;
  lastTopic: string | null;
  lastTimeframe: string | null;
  plan: string;
  visitDayOffset: number;
  funnelAnchorDate: string | null;
  historyLen: number;
  assistantCount: number;
};

export type WillDrawCardInput = {
  isGuest: boolean;
  userMessage: string;
  topic: string | null;
  timeframe: string | null;
  prevCount: number;
  plan: string;
  funnelAnchorDate: string | null;
  visitDayOffset: number;
  lastTopic: string | null;
  lastTimeframe: string | null;
  assistantCountBefore: number;
  historyLen: number;
  /** Ultimo messaggio assistente (testo); per sì brevi dopo «un’altra carta?». */
  lastAssistantContent?: string | null;
};

/** L’utente chiede esplicitamente un nuovo tiro nello stesso messaggio. */
export function userExplicitlyWantsAnotherCard(userMessage: string): boolean {
  const t = userMessage.trim();
  return /\b(un[''\u2019]altra carta|altra carta|nuova carta|altra tirata|pesc(?:a|are|o|hi)|estra(?:i|ggo|ggi)|tira(?:re)?\s+(?:un[''\u2019]?a\s+)?carta|another card|otra carta|nova carta)\b/i.test(
    t,
  );
}

/** Sì / certo / ok breve dopo che l’assistente ha proposto un’altra carta. */
export function isShortAffirmationForCard(userMessage: string): boolean {
  const t = userMessage.trim();
  if (t.length === 0 || t.length > 28) return false;
  return /^(s[iìí]!?\s*|certo!?\s*|ok!?\s*|okay!?\s*|va bene!?\s*|d'accordo!?\s*|sí!?\s*|dale!?\s*|yes!?\s*|yep!?\s*)$/i.test(
    t,
  );
}

/** L’ultima risposta dell’assistente invitava a un’altra carta / tirata. */
export function lastAssistantOfferedAnotherCard(
  lastAssistantContent: string | null | undefined,
): boolean {
  if (!lastAssistantContent?.trim()) return false;
  const t = lastAssistantContent;
  return /\b(un[''\u2019]altra carta|altra carta per|esplora(?:re)?\s+un[''\u2019]altra|un[''\u2019]altra carta per|another card|draw another|explor\w*\s+otra|nueva carta|une autre carte)\b/i.test(
    t,
  );
}

export function computeWillDrawCard(input: WillDrawCardInput): boolean {
  const {
    isGuest,
    userMessage,
    topic,
    timeframe,
    prevCount,
    plan,
    funnelAnchorDate,
    visitDayOffset,
    lastTopic,
    lastTimeframe,
    lastAssistantContent = null,
  } = input;

  /** Ospite (nessun JWT): mai carte — le tirate sono solo per utenti autenticati. */
  if (isGuest) return false;

  /** Free: dopo 3 carte mostrate non si tira più (allineato al paywall in route). */
  if (plan === "free" && prevCount >= 3) {
    return false;
  }

  const lastContext = { topic: lastTopic, timeframe: lastTimeframe };
  const currentContext = { topic, timeframe };

  const isFirstCard = prevCount === 0;
  const topicChanged =
    currentContext.topic !== null && currentContext.topic !== lastContext.topic;
  const timeframeChanged =
    currentContext.timeframe !== null &&
    currentContext.timeframe !== lastContext.timeframe;
  const isNewDirection =
    currentContext.topic === null && userMessage.length > 20 && prevCount > 0;

  const explicitWantsAnotherCard =
    userExplicitlyWantsAnotherCard(userMessage) ||
    (lastAssistantOfferedAnotherCard(lastAssistantContent) &&
      isShortAffirmationForCard(userMessage));

  const shouldGenerateCard =
    isFirstCard ||
    topicChanged ||
    timeframeChanged ||
    isNewDirection ||
    explicitWantsAnotherCard;

  /** Solo giorno funnel 0 e meno di 3 carte già mostrate (free + anchor). */
  const allowNewCardDraw =
    plan !== "free" ||
    isGuest ||
    !funnelAnchorDate ||
    (visitDayOffset === 0 && prevCount < 3);

  /**
   * Unico gate “soft” lato conversazione: utente autenticato (`!isGuest` sopra) + regole sotto.
   * Nessun ritardo sul primo messaggio: dopo il login la prima carta può uscire al primo turno se
   * `shouldGenerateCard` è vero (es. prima carta in sessione: prevCount === 0).
   */
  return (
    !isGuest && shouldGenerateCard && allowNewCardDraw
  );
}
