import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import type { AppLocale } from "@/lib/i18n/config";
import { FALLBACK_LOCALE, normalizeLocale } from "@/lib/i18n/config";
import { tChat } from "@/lib/i18n/dictionaries";
import { assignVariant } from "@/lib/experiments/assignVariant";
import { buildChatSystemPrompt } from "@/lib/chat-endpoint/build-system-prompt";
import { callOpenAIChat } from "@/lib/chat-endpoint/call-openai";
import { getChatEndpointSupabaseAdmin } from "@/lib/chat-endpoint/supabase-admin";

export const runtime = "nodejs";

type UserRow = {
  id: string;
  plan: string | null;
  cards_shown: number | null;
  last_topic: string | null;
  last_timeframe: string | null;
  last_card_name: string | null;
};

type MessageRow = {
  role: string;
  content: string;
  created_at?: string;
};

type TarotCardPayload = { name: string; image: string };

function generateTarotCard(_context: { message: string }) {
  const tarotDeck = [
    "the-fool",
    "the-magician",
    "the-high-priestess",
    "the-empress",
    "the-emperor",
    "the-hierophant",
    "the-lovers",
    "the-chariot",
    "strength",
    "the-hermit",
    "wheel-of-fortune",
    "justice",
    "the-hanged-man",
    "death",
    "temperance",
    "the-devil",
    "the-tower",
    "the-star",
    "the-moon",
    "the-sun",
    "judgement",
    "the-world",
  ];

  const randomIndex = Math.floor(Math.random() * tarotDeck.length);
  const selectedCard = tarotDeck[randomIndex];

  return [
    {
      name: selectedCard,
      image: `/cards/${selectedCard}.png`,
    },
  ];
}

function detectTopic(message: string): string | null {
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

function detectTimeframe(message: string): string | null {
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

const SEMANTIC_TOPICS = new Set([
  "love",
  "work",
  "family",
  "money",
  "life",
]);

async function detectSemanticContext(message: string): Promise<string | null> {
  const prompt = `
Classify the topic into one of:
love, work, family, money, life

Message:
${JSON.stringify(message)}

Answer with ONE word only.
`;

  const result = await callOpenAIChat({
    systemPrompt:
      "You classify user messages. Reply with exactly one lowercase word from: love, work, family, money, life. No other text.",
    messages: [{ role: "user", content: prompt }],
  });

  if (!result.ok) {
    return null;
  }

  const raw = result.content.trim().toLowerCase();
  const firstToken = raw.split(/[\s,.!?]+/)[0]?.replace(/[^a-z]/g, "") ?? "";
  if (SEMANTIC_TOPICS.has(firstToken)) {
    return firstToken;
  }
  return null;
}


export async function POST(req: Request) {
  console.log("[FLOW] start POST");
  console.log("[chat API] START");
  let trackingData:
    | {
        userId: string;
        variant_type: string;
        timestamp: number;
        cards_shown: number | null;
        paywall_seen: boolean;
        converted: boolean;
      }
    | undefined;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    console.error("[chat API] ERROR: config");
    console.log("[TRACKING]", JSON.stringify(trackingData));
    return NextResponse.json(
      { error: "Server misconfiguration" },
      { status: 500 },
    );
  }
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "");

  const supabaseAuth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      global: {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
      },
    },
  );

  let userId: string;
  let isGuest = false;
  let authUser: { id: string; email?: string | null } | null = null;

  if (token) {
    console.log("[chat API] before reading user");
    console.log("[chat API] reading user...");
    const {
      data: { user },
      error: authUserErr,
    } = await supabaseAuth.auth.getUser();
    console.log("[chat API] user result:", user);
    console.log("[chat API] after reading user");
    if (!authUserErr && user) {
      userId = user.id;
      authUser = user;
    } else {
      isGuest = true;
      userId = crypto.randomUUID();
    }
  } else {
    isGuest = true;
    userId = crypto.randomUUID();
  }
  const devUserId =
    process.env.NODE_ENV === "development"
      ? req.headers.get("x-test-user") || userId
      : userId;
  const variant_type = assignVariant(devUserId);
  trackingData = {
    userId,
    variant_type,
    timestamp: Date.now(),
    cards_shown: null as number | null,
    paywall_seen: false,
    converted: false,
  };
console.log("USER ID 👉", userId);
  let userMessage: string;
  let locale: AppLocale = FALLBACK_LOCALE;
  try {
    const body = await req.json();
    console.log("API BODY 👉", body);
    const localeRaw = (body as { locale?: unknown }).locale;
    locale =
      typeof localeRaw === "string" ? normalizeLocale(localeRaw) : FALLBACK_LOCALE;
    const message =
      typeof (body as { message?: unknown }).message === "string"
        ? (body as { message: string }).message.trim()
        : "";
    if (!message) {
      console.log("[TRACKING]", JSON.stringify(trackingData));
      return NextResponse.json({ error: "message required" }, { status: 400 });
    }
    userMessage =
      message === "**INIT**" ? "Inizia la lettura" : message;
  } catch (error) {
    console.error("[chat API] error reading user:", error);
    console.log("[TRACKING]", JSON.stringify(trackingData));
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const supabase = getChatEndpointSupabaseAdmin();

  const persistExperimentTracking = () => {
    void (async () => {
      try {
        if (!trackingData) return;
        const { error } = await supabase.from("experiments_tracking").insert({
          user_id: trackingData.userId,
          variant_type: trackingData.variant_type,
          cards_shown: trackingData.cards_shown,
          paywall_seen: trackingData.paywall_seen,
          converted: trackingData.converted,
          created_at: new Date().toISOString(),
        });
        if (error) throw error;
      } catch {
        // ignore
      }
    })();
  };

  let profile: UserRow;

  if (!isGuest) {
    console.log("[chat API] before users query");
    const { data: firstUserRow, error: firstUserErr } = await supabase
      .from("users")
      .select(
        "id, plan, cards_shown, last_topic, last_timeframe, last_card_name",
      )
      .eq("id", userId)
      .maybeSingle();

    console.log("[chat API] users query result:", firstUserRow);
    console.error("[chat API] users query error:", firstUserErr);
    console.error("[chat API] firstUserErr:", firstUserErr);

    if (firstUserErr) {
      console.error("[chat API] DB ERROR:", firstUserErr);
      console.log("[chat API] USER DATA:", firstUserRow);
      console.error("[chat API] ERROR: read user");
      console.log("[TRACKING]", JSON.stringify(trackingData));
      return NextResponse.json(
        { error: "Failed to read user" },
        { status: 500 },
      );
    }

    if (!firstUserRow) {
      const insertPayload: {
        id: string;
        plan: string;
        message_count: number;
        cards_shown: number;
        email?: string;
      } = {
        id: userId,
        plan: "free",
        message_count: 0,
        cards_shown: 0,
      };
      if (authUser?.email) {
        insertPayload.email = authUser.email;
      }
      await supabase.from("users").upsert(insertPayload, {
        onConflict: "id",
      });
    }

    let { data: userRow, error: secondUserErr } = await supabase
      .from("users")
      .select(
        "id, plan, cards_shown, last_topic, last_timeframe, last_card_name",
      )
      .eq("id", userId)
      .maybeSingle();

    console.log("[chat API] users query result:", userRow);
    console.error("[chat API] users query error:", secondUserErr);
    console.error("[chat API] secondUserErr:", secondUserErr);

    console.log("USER ROW 👉", userRow);
    if (secondUserErr || !userRow) {
      await new Promise((r) => setTimeout(r, 400));
      const retrySelect = await supabase
        .from("users")
        .select(
          "id, plan, cards_shown, last_topic, last_timeframe, last_card_name",
        )
        .eq("id", userId)
        .maybeSingle();
      console.log("[chat API] users query result:", retrySelect.data);
      console.error("[chat API] users query error:", retrySelect.error);
      userRow = retrySelect.data;
      secondUserErr = retrySelect.error;
      console.error("[chat API] secondUserErr:", secondUserErr);
    }

    if (secondUserErr || !userRow) {
      console.error("[chat API] DB ERROR:", firstUserErr || secondUserErr);
      console.log("[chat API] USER DATA:", userRow);
      console.error("[chat API] ERROR: read user");
      console.log("[TRACKING]", JSON.stringify(trackingData));
      return NextResponse.json(
        { error: "Failed to read user" },
        { status: 500 },
      );
    }

    console.log("[chat API] after users query");
    profile = userRow as UserRow;
  } else {
    profile = {
      id: userId,
      plan: "free",
      cards_shown: 0,
      last_topic: null,
      last_timeframe: null,
      last_card_name: null,
    };
  }

  const plan = profile.plan ?? "free";
  const prevCount = profile.cards_shown ?? 0;

  if (plan === "free" && prevCount >= 2) {
    trackingData.paywall_seen = true;
    persistExperimentTracking();
    console.log("[TRACKING]", JSON.stringify(trackingData));
    console.log("[FLOW] before PAYWALL return (after 2 cards shown)");
    return NextResponse.json({ type: "PAYWALL", reply: null, cards: [] });
  }

  const lastContext = {
    topic: profile.last_topic ?? null,
    timeframe: profile.last_timeframe ?? null,
  };

  console.log("[chat API] before load messages");
  const { data: historyRows, error: histErr } = await supabase
    .from("messages")
    .select("role, content, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  console.log("[chat API] after load messages");
  if (histErr) {
    console.error(histErr);
    console.error("[chat API] ERROR: load messages");
    console.log("[TRACKING]", JSON.stringify(trackingData));
    return NextResponse.json(
      { error: "Failed to load messages" },
      { status: 500 },
    );
  }

  const stopWords = ["ok", "okay", "capisco", "grazie", "yes", "no"];

  const hasStopWord = stopWords.some((word) =>
    userMessage.toLowerCase().includes(word),
  );
  const isMeaningfulMessage = userMessage.length > 20;

  let topic = detectTopic(userMessage);
  if (
    topic === null &&
    prevCount > 0 &&
    isMeaningfulMessage &&
    !hasStopWord
  ) {
    topic = (await detectSemanticContext(userMessage)) ?? null;
  }

  const currentContext = {
    topic,
    timeframe: detectTimeframe(userMessage),
  };

  const isFirstCard = prevCount === 0;
  const topicChanged =
    currentContext.topic !== null &&
    currentContext.topic !== lastContext.topic;
  const timeframeChanged =
    currentContext.timeframe !== null &&
    currentContext.timeframe !== lastContext.timeframe;

  const isNewDirection =
    currentContext.topic === null &&
    userMessage.length > 20 &&
    prevCount > 0;

  const shouldGenerateCard =
    isFirstCard ||
    topicChanged ||
    timeframeChanged ||
    isNewDirection;

  const assistantCountBefore = (historyRows ?? []).filter(
    (m) => m.role === "assistant",
  ).length;

  // Dopo due messaggi assistente in intro: si possono tirare carte (niente blocco per messaggi brevi/keyword).
  const shouldBlockCard = assistantCountBefore < 2;

  const cards: TarotCardPayload[] =
    !shouldBlockCard && shouldGenerateCard
      ? generateTarotCard({ message: userMessage })
      : [];

  console.log("CARDS 👉", cards);

  const hasCard = Array.isArray(cards) && cards.length > 0;
  const nextCount = hasCard ? prevCount + 1 : prevCount;

  if (
    isGuest &&
    Array.isArray(cards) &&
    cards.length > 0 &&
    (prevCount + 1) >= 2
  ) {
    console.log("[FLOW] before LOGIN return");
    return NextResponse.json({
      type: "LOGIN",
      reply: null,
      cards: [],
    });
  }

  trackingData.cards_shown = nextCount;

  if (
    !isGuest &&
    (hasCard ||
      currentContext.topic !== null ||
      currentContext.timeframe !== null)
  ) {
    console.log("[chat API] before update cards");
    const updatePayload: {
      cards_shown?: number;
      last_topic?: string | null;
      last_timeframe?: string | null;
      last_card_name?: string | null;
    } = {};
    if (hasCard) {
      updatePayload.cards_shown = nextCount;
      updatePayload.last_card_name = cards[0]?.name ?? null;
    }
    if (currentContext.topic !== null) {
      updatePayload.last_topic = currentContext.topic;
    }
    if (currentContext.timeframe !== null) {
      updatePayload.last_timeframe = currentContext.timeframe;
    }
    if (Object.keys(updatePayload).length > 0) {
      const { error: upErr } = await supabase
        .from("users")
        .update(updatePayload)
        .eq("id", userId);

      if (upErr) {
        console.error("[chat API] ERROR: update cards");
        console.log("[TRACKING]", JSON.stringify(trackingData));
        return NextResponse.json(
          { error: "Failed to update cards_shown" },
          { status: 500 },
        );
      }
      console.log("[chat API] after update cards");
    }
  }

  let history = (historyRows ?? []) as MessageRow[];
  if (plan === "base" && history.length > 3) {
    history = history.slice(-3);
  }

  const openaiMessages = history
    .filter(
      (m) =>
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string",
    )
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

  let systemPrompt = buildChatSystemPrompt({
    plan,
    historyLength: openaiMessages.length,
    variant_type,
    introPhase: prevCount === 0,
    locale,
  });
  if (hasCard && cards[0]?.name) {
    systemPrompt = `${systemPrompt}\n\n---\nCard provided by the system for this turn (use ONLY this card name in your interpretation): ${cards[0].name}`;
  } else if (!hasCard && profile.last_card_name) {
    systemPrompt = `${systemPrompt}\n\n---\nContinue deepening the SAME card as before (no new draw): ${profile.last_card_name}. Do not introduce a different card.`;
  }
console.log("SYSTEM PROMPT 👉", systemPrompt);
  console.log("[FLOW] before OpenAI");
  const ai = await callOpenAIChat({
    systemPrompt,
    messages: [...openaiMessages, { role: "user" as const, content: userMessage }],
  });

  console.log("[FLOW] after OpenAI");
  if (!ai.ok) {
    console.log("[TRACKING]", JSON.stringify(trackingData));
    return NextResponse.json(
      { error: ai.error },
      { status: ai.status },
    );
  }

  let reply = ai.content;
  const firstCardAfterIntro =
    hasCard && prevCount === 0 && assistantCountBefore === 2;
  if (firstCardAfterIntro) {
    reply = tChat(locale, "cardIntroPrefix") + reply;
  }
  console.log("[chat API] MODEL REPLY:", reply);

  console.log("[chat API] before save messages");
  const { error: insErr } = await supabase.from("messages").insert([
    { user_id: userId, role: "user", content: userMessage },
    { user_id: userId, role: "assistant", content: reply },
  ]);

  console.log("[chat API] after save messages");
  if (insErr) {
    console.error("[chat API] ERROR: save messages");
    console.log("[TRACKING]", JSON.stringify(trackingData));
    return NextResponse.json(
      { error: "Failed to save messages" },
      { status: 500 },
    );
  }

  console.log("[chat API] SUCCESS RESPONSE");
  trackingData.converted = false;
  persistExperimentTracking();
  console.log("[TRACKING]", JSON.stringify(trackingData));
  console.log("[FLOW] before MESSAGE return");
  return NextResponse.json({
    type: "MESSAGE",
    reply,
    cards,
  });
}
