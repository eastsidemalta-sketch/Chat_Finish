/**
 * Logica allineata a `src/app/api/chat/route.ts` per sapere se in questo turno
 * verrà generata una carta (solo utenti autenticati).
 * `topicRegex` = solo `detectTopic` (come il client); `topicForSession` sul server
 * include anche la classificazione semantica, per confrontare `last_topic` nel DB.
 */

import { FREE_CHAT_MAX_CARDS_PER_DAY_VISIT_1_2 } from "@/lib/chat-endpoint/free-chat-limits";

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
  if (
    /\b(life|vita|path|destino|everything|salute|mentale|benessere|ansia|stress)\b/i.test(
      t,
    )
  ) {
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
  if (
    /\b(future|futuro|avvenire|will|ahead|tomorrow|mañana|domani|prossim|in\s+futuro)\b/i.test(
      t,
    )
  ) {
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
  /** Messaggi utente dopo l’ultimo tiro (DB); per allineare typing / `computeWillDrawCard`. */
  userMessagesSinceLastCard: number;
  /** Carte tirate oggi UTC (free, giorni funnel 1–2); 0 se non applicabile o colonna assente. */
  cardsDrawnTodayUtc: number;
  /** Valore salvato in `users.chat_draw_session_id` (confronto con sessionStorage). */
  chatDrawSessionIdFromDb: string | null;
  /**
   * Se true, il prossimo POST /api/chat tornerà PAYWALL — il client può bloccare l’input prima del redirect.
   */
  nextMessagePaywall?: boolean;
  /** Carte tirate nella sessione corrente (per logica basic/premium lato client). */
  sessionCardCount?: number;
};

/**
 * Messaggio lungo dopo la prima carta che sposta focus (futuro, salute mentale, nuova lettura).
 * Evita un secondo tiro su «sì» / riflessioni brevi sulla stessa carta.
 */
export function userMessageSuggestsSecondSpread(userMessage: string): boolean {
  const t = userMessage.trim();
  if (t.length < 18) return false;
  return /\b(?:futuro|avvenire|domani|prossim|un[''\u2019]altra|un[''\u2019]altra\s+lettura|nuova\s+fase|salute\s+mentale|benessere\s+mentale|benessere|ansia|stato\s+mentale|cammino|percorso|insight|esplorare|concentrarci|voglio\s+vedere|vorrei\s+vedere|nuovo\s+aspetto|altro\s+aspetto|terza\s+carta|altra\s+domanda)\b/i.test(
    t,
  );
}

/**
 * Approfondimento chiaro o cambio tema / focus — momento valido per un nuovo tiro (non solo passato/presente/futuro).
 * Esclusi messaggi troppo corti o solo conferma.
 */
export function userMessageSuggestsDeepeningOrTopicShift(userMessage: string): boolean {
  const t = userMessage.trim();
  if (t.length < 18) return false;
  return /\b(?:approfondire|approfondimento|in\s+profondità|più\s+in\s+profondità|più\s+a\s+fondo|altro\s+aspetto|un\s+altro\s+aspetto|nuovo\s+aspetto|altro\s+angolo|un\s+altro\s+angolo|cambio\s+(?:di\s+)?tema|nuovo\s+tema|altro\s+tema|parliamo\s+d['']altro|parlare\s+d['']altro|parlare\s+di\s+altro|un['']altra\s+cosa|altra\s+domanda|domanda\s+diversa|vorrei\s+andare\s+oltre|voglio\s+andare\s+oltre|passiamo\s+a\s+un\s+altro|non\s+riguarda\s+più|riguarda\s+invece|focalizziamoci\s+su|concentr(?:iamo|iamoci)\s+su\s+un\s+altro|dig\s+deeper|go\s+deeper|deeper\s+dive|another\s+angle|different\s+question|new\s+topic|shift\s+(?:the\s+)?focus|something\s+else|profundizar|profundicemos|outro\s+tema|outro\s+ângulo|aprofundar|outro\s+âmbito|vertiefen|tiefen\s+gehen|anderer\s+aspekt|neues\s+thema|wechsel\w*\s+thema|approfondir|autre\s+sujet|autre\s+angle|un\s+autre\s+regard)\b/i.test(
    t,
  );
}

export type WillDrawCardInput = {
  isGuest: boolean;
  userMessage: string;
  /** Solo `detectTopic` (regex), allineato al client — per `isNewDirection`. */
  topicRegex: string | null;
  /** Topic per confronto con `last_topic` (server: semantic+regex; client: solo regex). */
  topicForSession: string | null;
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
  /** Primo messaggio con nuovo `chatSessionId` (login / tab): carta obbligatoria se il piano lo consente. */
  forceFirstMessageInNewSession?: boolean;
  /**
   * Messaggi utente già registrati dopo l’ultimo tiro con carta (`users.chat_messages_since_last_card`).
   * A soglia → nuovo tiro obbligatorio.
   */
  userMessagesSinceLastCard?: number;
  /**
   * Carte già tirate nel giorno UTC corrente (solo free, giorni funnel 1–2; da `users.chat_cards_*`).
   */
  cardsDrawnTodayUtc?: number;
};

/** Massimo messaggi utente consecutivi senza nuova carta dopo un tiro; al successivo si forza il tiro. */
export const MAX_USER_MESSAGES_WITHOUT_NEW_CARD = 2;

/** L’utente chiede esplicitamente un nuovo tiro nello stesso messaggio. */
export function userExplicitlyWantsAnotherCard(userMessage: string): boolean {
  const t = userMessage.trim();
  return /\b(un[''\u2019]altra carta|altra carta|seconda carta|terza carta|nuova carta|altra tirata|pesc(?:a|are|o|hi)|estra(?:i|ggo|ggi)|tira(?:re)?\s+(?:un[''\u2019]?a\s+)?carta|another card|second card|third card|otra carta|nova carta|segunda carta)\b/i.test(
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
    topicRegex,
    topicForSession,
    timeframe,
    prevCount,
    plan,
    funnelAnchorDate,
    visitDayOffset,
    lastTopic,
    lastTimeframe,
    lastAssistantContent = null,
    forceFirstMessageInNewSession = false,
    userMessagesSinceLastCard = 0,
    cardsDrawnTodayUtc = 0,
  } = input;

  /** Ospite (nessun JWT): mai carte — le tirate sono solo per utenti autenticati. */
  if (isGuest) return false;

  /** Free: dopo 3 carte mostrate non si tira più (allineato al paywall in route). */
  if (plan === "free" && prevCount >= 3) {
    return false;
  }

  const lastContext = { topic: lastTopic, timeframe: lastTimeframe };

  const isFirstCard = prevCount === 0;
  const topicChanged =
    topicForSession !== null && topicForSession !== lastContext.topic;
  const timeframeChanged =
    timeframe !== null && timeframe !== lastContext.timeframe;
  const isNewDirection =
    topicRegex === null &&
    userMessage.length > 20 &&
    prevCount > 0;

  const explicitWantsAnotherCard =
    userExplicitlyWantsAnotherCard(userMessage) ||
    (lastAssistantOfferedAnotherCard(lastAssistantContent) &&
      isShortAffirmationForCard(userMessage));

  /**
   * Dopo una o più carte già mostrate (fino a 2): nuovo focus (futuro, approfondimento, cambio tema, ecc.) → tiro con immagine.
   * Allineato al limite free 3 carte (`prevCount` 0 = prima carta, 1 = seconda, 2 = terza).
   */
  const secondSpreadExploration =
    prevCount >= 1 &&
    prevCount < 3 &&
    (userMessageSuggestsSecondSpread(userMessage) ||
      userMessageSuggestsDeepeningOrTopicShift(userMessage)) &&
    !isShortAffirmationForCard(userMessage);

  const shouldGenerateCard =
    isFirstCard ||
    topicChanged ||
    timeframeChanged ||
    isNewDirection ||
    explicitWantsAnotherCard ||
    secondSpreadExploration;

  const mustDrawFromStreak =
    userMessagesSinceLastCard >= MAX_USER_MESSAGES_WITHOUT_NEW_CARD;

  const mustDraw =
    forceFirstMessageInNewSession || mustDrawFromStreak || shouldGenerateCard;

  /**
   * Free + anchor: fino a 3 carte totali e finché la visita funnel è < 3 (allineato al gate paywall in route;
   * prima era solo `visitDayOffset === 0`, così dopo mezzanotte UTC non si poteva più tirare la 2ª/3ª carta).
   */
  const allowNewCardDraw =
    plan !== "free" ||
    isGuest ||
    !funnelAnchorDate ||
    (prevCount < 3 && visitDayOffset < 3);

  /** Free giorni 1–2: max `FREE_CHAT_MAX_CARDS_PER_DAY_VISIT_1_2` carte nello stesso giorno UTC. */
  const dailyCardCapReached =
    plan === "free" &&
    (visitDayOffset === 1 || visitDayOffset === 2) &&
    cardsDrawnTodayUtc >= FREE_CHAT_MAX_CARDS_PER_DAY_VISIT_1_2;

  /**
   * `forceFirstMessageInNewSession`: dopo login / nuovo tab, prima carta nel turno corrente.
   * Streak: dopo al massimo `MAX_USER_MESSAGES_WITHOUT_NEW_CARD` messaggi utente senza nuova carta,
   * il messaggio successivo **deve** pescare (obbligo di dialogo breve tra un tiro e l’altro).
   */
  return mustDraw && allowNewCardDraw && !dailyCardCapReached;
}
