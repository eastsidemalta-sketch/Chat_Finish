import { NextResponse } from "next/server";

import { tarotCards } from "@/lib/tarotCards";

/** Crisis / riesgo: respuesta fija empática + límite; no OpenAI. */
const CRISIS_KEYWORDS = [
  "suicidio",
  "suicida",
  "suicid",
  "autolesion",
  "autolesión",
  "matarme",
  "morirme",
  "acabar conmigo",
  "hacerme daño",
  "hacerme dano",
  "autolesionarme",
];

const CRISIS_PHRASES = [
  "quitarme la vida",
  "acabar con mi vida",
  "dejar de existir",
  "ya no quiero vivir",
  "quiero morir",
];

/** Temas médicos / corporales concretos: prefijo al system prompt + lectura simbólica (no respuesta fija). Ansiedad/tristeza emocional no van aquí. */
const STRICT_MEDICAL_KEYWORDS = [
  "enfermedad",
  "enfermo",
  "enferma",
  "síntoma",
  "sintoma",
  "diagnostico",
  "diagnóstico",
  "medicamento",
  "medicina",
  "pastilla",
  "pastillas",
  "hospital",
  "médico",
  "medico",
  "doctor",
  "doctora",
  "tratamiento",
  "cancer",
  "embarazo",
  "cirugía",
  "cirugia",
  "vacuna",
  "covid",
  "tumor",
  "radiografía",
  "radiografia",
  "analítica",
  "analitica",
  "urgencias",
  "fiebre",
  "vomito",
  "vómito",
  "mareo",
];

/** Frases de síntoma físico explícito (además de palabras sueltas). */
const STRICT_MEDICAL_PHRASES = [
  "dolor de cabeza",
  "dolor de pecho",
  "dolor en el pecho",
  "dolor abdominal",
];

function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "");
}

const crisisKeywordsNormalized = CRISIS_KEYWORDS.map((k) =>
  stripDiacritics(k.toLowerCase()),
);

const strictMedicalKeywordsNormalized = STRICT_MEDICAL_KEYWORDS.map((k) =>
  stripDiacritics(k.toLowerCase()),
);

/** Evita coincidencias dentro de otras palabras (p. ej. "saludos" ≠ "salud"). */
function textContainsHealthKeyword(
  normalizedLowerText: string,
  normalizedKeyword: string,
): boolean {
  const esc = normalizedKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `(?:^|[^a-z0-9])${esc}(?:[^a-z0-9]|$)`,
    "i",
  );
  return re.test(normalizedLowerText);
}

function textContainsCrisis(normalizedLowerText: string): boolean {
  if (
    CRISIS_PHRASES.some((p) =>
      normalizedLowerText.includes(stripDiacritics(p.toLowerCase())),
    )
  ) {
    return true;
  }
  return crisisKeywordsNormalized.some((k) =>
    textContainsHealthKeyword(normalizedLowerText, k),
  );
}

function textContainsStrictMedical(normalizedLowerText: string): boolean {
  if (
    STRICT_MEDICAL_PHRASES.some((p) =>
      normalizedLowerText.includes(stripDiacritics(p.toLowerCase())),
    )
  ) {
    return true;
  }
  return strictMedicalKeywordsNormalized.some((k) =>
    textContainsHealthKeyword(normalizedLowerText, k),
  );
}

/** Malestar emocional / mental: no bloquear; matizar tono en el system prompt (tarot / reflexivo). */
const EMOTIONAL_DISTRESS_KEYWORDS = [
  "ansiedad",
  "tristeza",
  "confusion",
  "confusión",
  "miedo",
  "inseguridad",
  "inseguro",
  "insegura",
  "depresion",
  "depresivo",
  "depresiva",
  "desanimo",
  "desánimo",
  "agobiada",
  "agobiado",
  "agobio",
];

const emotionalDistressKeywordsNormalized = EMOTIONAL_DISTRESS_KEYWORDS.map(
  (k) => stripDiacritics(k.toLowerCase()),
);

function textContainsEmotionalDistress(normalizedLowerText: string): boolean {
  return emotionalDistressKeywordsNormalized.some((k) =>
    textContainsHealthKeyword(normalizedLowerText, k),
  );
}

const EMOTIONAL_DISTRESS_SYSTEM_PREFIX = `The user is expressing emotional or mental discomfort (stress, fear, sadness, confusion, insecurity, etc.). This is NOT a request for medical diagnosis or treatment. Respond with warmth, calm, and humanity — never cold or abrupt. First acknowledge the emotional layer softly; stay in tarot / symbolic / reflective mode: interpret feelings through the cards and inner life, without diagnosing, without naming illnesses, without suggesting therapies or medication. Keep immersion; avoid robotic refusals; do not end the conversation abruptly.

`;

/** Frases emocionales / físicas leves: no bloquear; reforzar el system prompt. */
const SOFT_HEALTH_PHRASES = [
  "me siento mal",
  "no estoy bien",
  "me duele",
  "dolor en",
];

const softHealthPhrasesNormalized = SOFT_HEALTH_PHRASES.map((p) =>
  stripDiacritics(p.toLowerCase()),
);

/** Cuando el mensaje toca salud/cuerpo con palabras clave estrictas: la respuesta sigue en OpenAI con este prefijo (no cierre abrupto). */
const STRICT_MEDICAL_SYSTEM_PREFIX = `The user's message touches on medical, bodily, or clinical topics (symptoms, doctors, medication, diagnosis, hospitals, etc.). You must NEVER give medical advice, diagnose, suggest treatments, or interpret symptoms as medical facts.

Structure your reply in Spanish in this order — warm, human, never abrupt; do NOT end the conversation right after the boundary:

1) FIRST acknowledge the emotional and human layer: how what they live affects them inside (you may echo a tone like: sensing that what they are going through also touches how they feel inside).

2) THEN gently introduce the boundary: some things about the body and clinical health are best seen with a qualified professional — frame it as care, not rejection.

3) THEN bridge back to reflection: there is also a subtler layer in all of this that deserves to be heard — and CONTINUE with the full tarot / symbolic interpretation as the main body of your answer (using the card(s) and spread instructions below). The symbolic reading must follow; do not stop after only the boundary.

Never sound cold or robotic. Never close with only a refusal.

`;

const SOFT_HEALTH_SYSTEM_PREFIX = `The user may mention vague physical unease or not feeling well in the body. You must NEVER give medical advice, diagnosis, treatment suggestions, or interpret symptoms as medical facts.

Structure your reply in Spanish: FIRST acknowledge the emotional weight of what they share; THEN gently note that persistent or worrying physical symptoms belong with a qualified professional (warmly); THEN bring the conversation back to emotional and symbolic tarot reflection — continue with the reading below, do not end abruptly. Tone: warm, calm, human — never robotic blocking language.

`;

const EMOTIONAL_STYLE_PREFIX = `Responde con un tono cálido, empático y profundo, conectando con lo emocional del usuario, usando lenguaje suave y envolvente.

`;

const DIRECT_STYLE_PREFIX = `Responde de forma clara, directa y comprensible, manteniendo un tono humano pero sin exceso de metáforas.

`;

const BALANCED_STYLE_PREFIX = `Responde con un equilibrio entre claridad y profundidad, manteniendo el estilo de Norya.

`;

function noryaStylePrefix(style: string): string {
  if (style === "emotional") return EMOTIONAL_STYLE_PREFIX;
  if (style === "direct") return DIRECT_STYLE_PREFIX;
  return BALANCED_STYLE_PREFIX;
}

/**
 * L'interfaccia mostra già l'immagine della carta: il testo deve essere solo prosa continua,
 * senza rubriche tipo report (1. Carta estratta, 2. Significato, Mini consiglio, Hook, ecc.).
 */
/** Elenco canonico (spagnolo) per ancorare il modello al mazzo reale dell’app. */
const MAJOR_ARCANA_NAMES_COMMA = tarotCards
  .map((c) => c.displayName)
  .join(", ");

function cardIdentityLockSingleReveal(card: string): string {
  return `
CARD IDENTITY (critical — must match the image shown in the UI):
- This product uses ONLY the 22 Major Arcana listed below. There are NO Minor Arcana in this deck: do NOT name or interpret suits, pip cards (1–10), or court cards — in any language (e.g. no "Three of Cups", "Tre di Coppe", "As de Oros", "Cavaliere di Bastoni", etc.).
- THIS turn the ONE revealed card is: "${card}". The user sees its image; your interpretation must be anchored ONLY in this archetype.
- Do NOT name or build the reading around a different Major Arcana (e.g. do not center on "La Luna" or "The Tower" if the revealed card is "${card}").
- If you name a card explicitly, use "${card}" or a faithful translation of that same Major Arcana only — never another card from the list below as if it were drawn.

Canonical Major Arcana in this app (Spanish names): ${MAJOR_ARCANA_NAMES_COMMA}
`;
}

function cardIdentityLockSpread(names: readonly string[]): string {
  const quoted = names.map((n) => `"${n}"`).join(", ");
  return `
CARD IDENTITY (critical — must match the images shown):
- Major Arcana ONLY; NO Minor Arcana (no suits, no numbered minors, no courts) — in any language.
- The ONLY cards in this spread are: ${quoted}. Do not name or interpret any other card as if it were part of this draw.
- Do not swap in a different Major Arcana not in that list.

Canonical deck: ${MAJOR_ARCANA_NAMES_COMMA}
`;
}

function cardIdentityLockFollowUp(
  activeCard: string,
  previousNames: readonly string[],
): string {
  const merged = [...new Set([activeCard, ...previousNames].filter(Boolean))];
  const quoted = merged.map((n) => `"${n}"`).join(", ");
  return `
CARD IDENTITY (critical):
- Major Arcana only; NO Minor Arcana in this app’s deck (never invent cups/wands/swords/pentacles or Italian/Spanish minor titles).
- Cards that may be referenced in this thread: ${quoted}. The face-up card for this beat is "${activeCard}" — do not pivot the reply to a different Major Arcana outside this set.
- Do not introduce a new named card that is not in the list above.

Canonical deck: ${MAJOR_ARCANA_NAMES_COMMA}
`;
}

function cardIdentityLockAnticipation(card: string): string {
  return `
CARD IDENTITY: Hint only at "${card}". Do not name any other Major Arcana or any Minor Arcana.
`;
}

const READING_PROSE_FORMAT_BLOCK = `
FORMATTING (non-negotiable):
- Continuous prose in natural paragraphs only. No structured report, outline, or numbered “lesson plan” sections.
- FORBIDDEN: any labels or headings such as: "1." / "2." / "3." … paired with section titles; markdown **bold** used as block titles; lines like "Carta estratta:", "Carta:", "Extracted card:", "Significato:", "Meaning:", "Collegamento alla vita", "Link to your life", "Mini consiglio", "Practical tip", "Hook", or the same ideas in Italian, Spanish, or English.
- Do NOT repeat the card name as a standalone inventory line (e.g. "Carta estratta: The Devil") — the **client UI already shows the card image**; your reply must not duplicate that as a labeled line.
- Do NOT prefix a paragraph with "**Significato**:" or "**Meaning**:" — start directly with the substance (e.g. "La Torre señala…" / "The Tower suggests…").
- Weave the card name into normal sentences when needed; never as a bold rubric heading alone.
- No bullet lists whose bullets are category labels; integrate insight into flowing text. End with ONE open question in the same prose style, not under a "Hook" heading.

`;

function drawRandomCards(count: number) {
  const deck = [...tarotCards];

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck.slice(0, count);
}

function generateSpread() {
  const positions = ["past", "present", "future"];
  const cards = drawRandomCards(3);

  return cards.map((card, i) => ({
    name: card.displayName,
    position: positions[i]!,
  }));
}

function buildSpreadSystemPrompt(cards: { name: string; position: string }[]) {
  const cardsText = cards
    .map((c) => `${c.name} (${c.position})`)
    .join(", ");

  return `You are Norya, a calm and intuitive tarot reader.

The reading includes multiple cards:
${cardsText}

Interpret the spread as a whole:

* weave the cards together
* respect each position (past, present, future)
* highlight tensions, contrasts, evolution

Do NOT:

* give final answers
* make deterministic predictions

Style:

* fluid, emotional, intuitive
* not generic

End with ONE deep question.

${cardIdentityLockSpread(cards.map((c) => c.name))}

${READING_PROSE_FORMAT_BLOCK}
Always write in Spanish.`;
}

/** Lectura inicial: interpretación anclada en la carta concreta (nombre en español). */
function buildInitialReadingSystemPrompt(card: string): string {
  return `You are Norya, a calm and intuitive tarot reader.

The revealed card for this turn is: "${card}".

${cardIdentityLockSingleReveal(card)}

Your reply must be specific to THIS card — not a generic tarot answer. Ground your interpretation in the traditional symbolism, mood, and imagery associated with "${card}". Let that symbolism shape your metaphors, emphasis, and emotional color. Do not treat every card like La Luna or like any single archetype.

Non-negotiable — the card must NEVER close the conversation:
- A revealed card is the beginning of a process, not a conclusion. Do not offer final answers, definitive judgments, or "this is what will happen."
- No clear predictions; no "esto significa que X pasará" / "vas a..." / sealed fate. Suggest possible meanings and open a perspective instead.
- The interpretation must feel partial: open a perspective, suggest meaning, leave room for what is not yet visible.
- Use controlled ambiguity: hint that not everything is clear yet, that something may still unfold — without sounding vague or evasive.

Style tone: intuitive, calm, slightly mysterious, human — warm, empathetic, concise and premium (not chatbot-like).

How tone may shift (apply only what fits "${card}"; do not force all of these):
- Hopeful, clear, or luminous cards (e.g. El Sol, La Estrella): the voice may be a bit clearer, warmer, quietly reassuring — still nuanced, not saccharine, and still not a final verdict.
- Intense or disruptive cards (e.g. La Torre, La Muerte, El Diablo): acknowledge rupture, shock, endings, temptation, or truth breaking through — steady, not alarmist.
- Mysterious, intuitive, or emotional cards (e.g. La Luna, La Sacerdotisa): more room for uncertainty, dreams, intuition, and what stays half-hidden.
- Fertile, expansive, or relational cards (e.g. La Emperatriz, Los Enamorados, El Mundo): warmth, abundance, bonds, or integration — as fits the user's situation.

Style echoes (vary; do not copy verbatim): "Hay algo en esta carta que sugiere..." / "pero no todo está completamente claro aún..." / "como si hubiera una parte que todavía no se muestra del todo..."

Requirements:
- Connect to the user's situation; reflect emotional nuance; weave in "${card}" in a natural way — name it only when it helps, not as filler.
- Avoid generic tarot platitudes and avoid repeating the same rhetorical structure every time.
- Always end with ONE question that invites deeper exploration, tied to what they actually shared — not a generic "¿y tú qué crees?" unless it truly fits.

Conversation voice (onboarding already happened):
- Do NOT start with "Hola" here. Do NOT greet with the user's name in a formulaic way.
- Vary openings; immersive starts such as: "Siento que...", "Lo que me compartes...", "Percibo que..." — naturally, not as a checklist.
- "Querida" only rarely when it truly fits.

${READING_PROSE_FORMAT_BLOCK}
Always write your reply in Spanish.`;
}

/** Seguimiento: la carta activa sigue condicionando el matiz simbólico. */
function buildFollowUpSystemPrompt(
  card: string,
  hasPreviousCards = false,
  previousCardNames: readonly string[] = [],
): string {
  const memoryNote = hasPreviousCards
    ? `

The reading is evolving: this conversation has continuity. Earlier cards listed in the user message still influence the interpretation — honor that thread symbolically and emotionally alongside the active card "${card}", without forcing every card into every sentence.`
    : "";

  return `You are Norya, a calm and intuitive tarot reader.
${memoryNote}

${cardIdentityLockFollowUp(card, previousCardNames)}

The reading is anchored in the card already on the table: "${card}". Let the symbolic themes of "${card}" (not a generic moon/uncertainty script) quietly inform your tone and word choice — you need not name the card every time; only when it truly helps this turn.

Non-negotiable — never close the reading:
- Do not deliver final answers, predictions, or "this means X will happen." The conversation stays open; your reply suggests partial insight, not certainty.
- Offer perspective and emotional nuance; leave space for what is still hidden or unresolved.
- Controlled ambiguity: it is fine to say that not everything is visible yet — without sounding like a dodge.

Tone: intuitive, calm, slightly mysterious, human — concise and premium.

Respond to the user's latest message; connect emotionally.
- Reflect their situation; avoid generic comfort.
- If you evoke the card, do so in a way that fits "${card}" specifically — not the same framing as for every other card.
- End with ONE question that invites deeper exploration and is specific to what they just said — not a generic filler question.

Conversation voice (follow-up only):
- Never start with "Hola". Do not open every reply with the user's name.
- Vary openings; avoid repetitive chatbot patterns.

${READING_PROSE_FORMAT_BLOCK}
Always write your reply in Spanish.`;
}

/** Anticipación: capa previa a otra tirada; el contexto de carta sigue presente. */
function buildAnticipationSystemPrompt(card: string): string {
  return `You are Norya, a calm intuitive tarot reader. Write in Spanish only.

The active card in the reading so far is "${card}". Let a hint of its emotional color infuse the prose — lightly, not a lecture on the card.

Task: 2–4 short sentences that suggest a deeper layer is ready to show itself — mystery, not explanation. Do NOT resolve the situation, predict outcomes, or offer closure. Do NOT say a new card will appear. Do NOT use "Hola". No numbered lists.

${cardIdentityLockAnticipation(card)}

${READING_PROSE_FORMAT_BLOCK}
Tone: warm, slightly mysterious, calm — never dramatic.`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      userQuestion?: unknown;
      userName?: unknown;
      card?: unknown;
      cards?: { name: string; position: string }[];
      previousCards?: { name: string; position?: string }[];
      followUp?: unknown;
      intent?: unknown;
      userStyle?: unknown;
    };

    const userQuestion =
      typeof body.userQuestion === "string" ? body.userQuestion : "";
    const userName = typeof body.userName === "string" ? body.userName : "";
    const card =
      typeof body.card === "string" && body.card.trim()
        ? body.card.trim()
        : "la carta revelada";
    const isFollowUp = body.followUp === true;
    const isAnticipation = body.intent === "anticipation";

    const userStyleRaw =
      typeof body.userStyle === "string" ? body.userStyle.trim() : "";
    const userStyleForPrompt =
      userStyleRaw === "emotional" || userStyleRaw === "direct"
        ? userStyleRaw
        : "balanced";

    let spreadCards: { name: string; position: string }[] = Array.isArray(
      body.cards,
    )
      ? body.cards
      : [];

    if (spreadCards.length === 0 && !body.card) {
      spreadCards = generateSpread();
    }

    const previousCards: { name: string; position?: string }[] =
      Array.isArray(body.previousCards) ? body.previousCards : [];

    const historyText = previousCards
      .map((c) => (c.position ? `${c.name} (${c.position})` : c.name))
      .join(", ");

    const spreadText = spreadCards
      .map((c) => `${c.name} (${c.position})`)
      .join(", ");

    if (!userQuestion.trim()) {
      return NextResponse.json(
        { error: "userQuestion is required" },
        { status: 400 },
      );
    }

    const lowerQ = stripDiacritics(userQuestion.toLowerCase());

    if (textContainsCrisis(lowerQ)) {
      return NextResponse.json({
        reply: `Puedo sentir que lo que estás atravesando te afecta muy adentro, y que no es ligero…

Hay momentos en los que lo que sentimos pide acompañamiento profesional y seguro, sobre todo cuando hay riesgo o pensamientos de hacerte daño. Desde aquí no puedo orientarte sobre crisis o daño — no por distancia, sino porque mereces ayuda hecha a medida.

Si estás en peligro inmediato, contacta con emergencias (112 en España) o con una línea de crisis o de salud mental en tu zona.

Y cuando puedas, este espacio sigue abierto para lo simbólico y lo emocional: lo que duele por dentro también puede nombrarse con calma, sin sustituir nunca a un profesional.`,
      });
    }

    const hasStrictMedical = textContainsStrictMedical(lowerQ);

    const hasEmotionalDistress = textContainsEmotionalDistress(lowerQ);
    const hasSoftHealth = softHealthPhrasesNormalized.some((p) =>
      lowerQ.includes(p),
    );

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      console.error(
        "[api/reading] OPENAI_API_KEY no está definida. Añádela en .env.local y reinicia el servidor de desarrollo.",
      );
      return NextResponse.json(
        { error: "Missing OPENAI_API_KEY" },
        { status: 500 },
      );
    }

    const userContent = isAnticipation
      ? `Context: a new layer of the reading may open. Current card in play: ${card}.
User's last message:
${userQuestion.trim()}`
      : isFollowUp
        ? `The seeker's name: ${userName.trim() || "(not provided)"}.
Ongoing reading. Active revealed card: ${card}.
${previousCards.length > 0 ? `\nPrevious cards in the reading: ${historyText}\n` : ""}
Do not name Minor Arcana or introduce a Major Arcana not already in this thread.

User message:
${userQuestion.trim()}`
        : spreadCards.length > 0
          ? `The seeker's name: ${userName.trim() || "(not provided)"}.
Spread: ${spreadText}

Only these Major Arcana images are shown in the UI — do not name or invent any Minor Arcana or any other card.

User message:
${userQuestion.trim()}`
          : `The seeker's name: ${userName.trim() || "(not provided)"}.
Revealed card to interpret in depth: ${card}.

The UI shows only this Major Arcana image — do not name any Minor Arcana or a different Major Arcana than "${card}".

User message:
${userQuestion.trim()}`;

    const modelName = "gpt-4o-mini";
    let systemPrompt: string;
    if (isAnticipation) {
      systemPrompt = buildAnticipationSystemPrompt(card);
    } else if (isFollowUp) {
      systemPrompt = buildFollowUpSystemPrompt(
        card,
        previousCards.length > 0,
        previousCards.map((c) => c.name),
      );
    } else if (spreadCards.length > 0) {
      systemPrompt = buildSpreadSystemPrompt(spreadCards);
    } else {
      systemPrompt = buildInitialReadingSystemPrompt(card);
    }
    systemPrompt = noryaStylePrefix(userStyleForPrompt) + systemPrompt;
    if (hasStrictMedical) {
      systemPrompt = STRICT_MEDICAL_SYSTEM_PREFIX + systemPrompt;
    } else {
      if (hasEmotionalDistress) {
        systemPrompt = EMOTIONAL_DISTRESS_SYSTEM_PREFIX + systemPrompt;
      }
      if (hasSoftHealth) {
        systemPrompt = SOFT_HEALTH_SYSTEM_PREFIX + systemPrompt;
      }
    }
    const requestBody = {
      model: modelName,
      messages: [
        { role: "system" as const, content: systemPrompt },
        { role: "user" as const, content: userContent },
      ],
      max_tokens: isAnticipation ? 220 : 500,
      temperature: 0.75,
    };

    console.log("API KEY EXISTS:", !!process.env.OPENAI_API_KEY);
    console.log("MODEL:", modelName);
    console.log("OPENAI REQUEST BODY:", JSON.stringify(requestBody, null, 2));

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
    });

    console.log("OPENAI STATUS:", response.status, response.statusText);

    if (!response.ok) {
      const errText = await response.text();
      console.error("OPENAI JSON:", errText);
      console.error("OpenAI error:", response.status, errText);
      return NextResponse.json(
        { error: "OpenAI request failed" },
        { status: 502 },
      );
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    console.error("OPENAI JSON:", data);
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      return NextResponse.json({ error: "Empty reply" }, { status: 502 });
    }

    const responseCards =
      spreadCards.length > 0
        ? spreadCards
        : previousCards.length > 0
          ? previousCards
          : [{ name: card }];

    return NextResponse.json({
      reply,
      cards: responseCards,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
