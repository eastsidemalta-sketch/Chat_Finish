import { NextResponse } from "next/server";

import { tarotCards } from "@/lib/tarotCards";

/** Bloqueo duro: no se llama a OpenAI si la pregunta parece médica/sanitaria. */
const HEALTH_KEYWORDS = [
  "salud",
  "enfermedad",
  "dolor",
  "síntoma",
  "medico",
  "hospital",
  "ansiedad",
  "depresion",
  "embarazo",
  "cancer",
  "tratamiento",
];

function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "");
}

const healthKeywordsNormalized = HEALTH_KEYWORDS.map((k) =>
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

const SOFT_HEALTH_SYSTEM_PREFIX =
  "You must NOT give any medical advice, diagnosis, or health-related interpretation. If the user mentions feeling unwell, gently encourage seeking professional medical help and shift focus to emotional or introspective aspects.\n\n";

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

Always write in Spanish.`;
}

/** Lectura inicial: interpretación anclada en la carta concreta (nombre en español). */
function buildInitialReadingSystemPrompt(card: string): string {
  return `You are Norya, a calm and intuitive tarot reader.

The revealed card for this turn is: "${card}".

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

Always write your reply in Spanish.`;
}

/** Seguimiento: la carta activa sigue condicionando el matiz simbólico. */
function buildFollowUpSystemPrompt(
  card: string,
  hasPreviousCards = false,
): string {
  const memoryNote = hasPreviousCards
    ? `

The reading is evolving: this conversation has continuity. Earlier cards listed in the user message still influence the interpretation — honor that thread symbolically and emotionally alongside the active card "${card}", without forcing every card into every sentence.`
    : "";

  return `You are Norya, a calm and intuitive tarot reader.
${memoryNote}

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

Always write your reply in Spanish.`;
}

/** Anticipación: capa previa a otra tirada; el contexto de carta sigue presente. */
function buildAnticipationSystemPrompt(card: string): string {
  return `You are Norya, a calm intuitive tarot reader. Write in Spanish only.

The active card in the reading so far is "${card}". Let a hint of its emotional color infuse the prose — lightly, not a lecture on the card.

Task: 2–4 short sentences that suggest a deeper layer is ready to show itself — mystery, not explanation. Do NOT resolve the situation, predict outcomes, or offer closure. Do NOT say a new card will appear. Do NOT use "Hola". No numbered lists.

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
    const isHealth = healthKeywordsNormalized.some((k) =>
      textContainsHealthKeyword(lowerQ, k),
    );
    if (isHealth) {
      return NextResponse.json({
        reply:
          "Para cualquier tema relacionado con la salud, es importante consultar con un profesional médico o una institución sanitaria cualificada.",
      });
    }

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
User message:
${userQuestion.trim()}`
        : spreadCards.length > 0
          ? `The seeker's name: ${userName.trim() || "(not provided)"}.
Spread: ${spreadText}

User message:
${userQuestion.trim()}`
          : `The seeker's name: ${userName.trim() || "(not provided)"}.
Revealed card to interpret in depth: ${card}.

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
      );
    } else if (spreadCards.length > 0) {
      systemPrompt = buildSpreadSystemPrompt(spreadCards);
    } else {
      systemPrompt = buildInitialReadingSystemPrompt(card);
    }
    if (hasSoftHealth) {
      systemPrompt = SOFT_HEALTH_SYSTEM_PREFIX + systemPrompt;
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
