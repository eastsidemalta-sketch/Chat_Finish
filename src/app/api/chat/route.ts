import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { PostgrestError } from "@supabase/supabase-js";

import type { AppLocale } from "@/lib/i18n/config";
import { FALLBACK_LOCALE, normalizeLocale } from "@/lib/i18n/config";
import { appendChatContinuationIfMissing, tChat } from "@/lib/i18n/dictionaries";
import {
  normalizeVariantType,
  type FunnelVariant,
} from "@/lib/experiments/assignVariant";
import { resolveInitialVariant } from "@/lib/experiments/resolveInitialVariant";
import { buildChatSystemPrompt } from "@/lib/chat-endpoint/build-system-prompt";
import { callOpenAIChat } from "@/lib/chat-endpoint/call-openai";
import {
  classifyChatHealthMessage,
  getChatHealthSystemPrefix,
} from "@/lib/chat-endpoint/chat-health-boundary";
import {
  computeWillDrawCard,
  detectTimeframe,
  detectTopic,
  MAX_USER_MESSAGES_WITHOUT_NEW_CARD,
} from "@/lib/chat-endpoint/compute-will-draw-card";
import {
  FREE_CHAT_ASSISTANT_LIMIT_ANCHOR_DAY,
  FREE_CHAT_ASSISTANT_LIMIT_VISIT_DAY_1_2,
} from "@/lib/chat-endpoint/free-chat-limits";
import {
  computeNextMessagePaywallLocked,
  countAssistantMessagesOnUtcDaySince,
} from "@/lib/chat-endpoint/chat-next-message-paywall";
import { sanitizeTarotAssistantReply } from "@/lib/chat-endpoint/sanitize-tarot-reply";
import { getChatEndpointSupabaseAdmin } from "@/lib/chat-endpoint/supabase-admin";
import {
  getCardLockBlock,
  getContinueSameCardBlock,
} from "@/lib/chat-endpoint/major-arcana-only-rules";
import { replaceMinorArcanaWithDrawnCard } from "@/lib/chat-endpoint/replace-minor-arcana-in-reply";
import { enforceDrawnCardNameInReply } from "@/lib/enforceTarotCardNameInReply";
import { tarotDisplayNameForSlug } from "@/lib/tarotCardLocaleNames";

export const runtime = "nodejs";

/** Evita stringhe spurie che passano truthy ma non sono JWT (es. "undefined"). */
function parseBearerToken(authHeader: string | null): string | null {
  if (!authHeader?.trim()) return null;
  const raw = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!raw || raw === "undefined" || raw === "null") return null;
  return raw;
}

type UserRow = {
  id: string;
  plan: string | null;
  cards_shown: number | null;
  last_topic: string | null;
  last_timeframe: string | null;
  last_card_name: string | null;
  /** Allineato al client (sessionStorage); se diverso da quello inviato = nuovo login → si può ripetere la stessa carta. */
  chat_draw_session_id?: string | null;
  source_id: string | null;
  country_id: string | null;
  variant_type: string | null;
  /** YYYY-MM-DD UTC — primo giorno funnel */
  funnel_anchor_date: string | null;
  funnel_d1_card_count: number | null;
  /** Messaggi utente dopo l’ultimo tiro con carta (soglia → tiro forzato). */
  chat_messages_since_last_card?: number | null;
  /** Limite 10 messaggi assistente free: contano solo i messaggi con created_at >= questo istante (post-login). */
  chat_free_quota_since?: string | null;
  /** Giorno UTC (YYYY-MM-DD) dell’ultimo aggiornamento del contatore carte giornaliere (giorni funnel 1–2). */
  chat_cards_last_utc_day?: string | null;
  /** Carte tirate in `chat_cards_last_utc_day` (max 2/giorno UTC in quei giorni). */
  chat_cards_count_on_last_utc_day?: number | null;
};

const USER_ROW_SELECT_BASE =
  "id, plan, cards_shown, last_topic, last_timeframe, last_card_name, source_id, country_id, variant_type, funnel_anchor_date, funnel_d1_card_count";
const USER_ROW_SELECT_WITH_SESSION = `${USER_ROW_SELECT_BASE}, chat_draw_session_id`;
const USER_ROW_SELECT_WITH_SESSION_AND_STREAK = `${USER_ROW_SELECT_WITH_SESSION}, chat_messages_since_last_card`;
const USER_ROW_SELECT_WITH_SESSION_STREAK_QUOTA = `${USER_ROW_SELECT_WITH_SESSION_AND_STREAK}, chat_free_quota_since`;
const USER_ROW_SELECT_WITH_DAILY_CARDS = `${USER_ROW_SELECT_WITH_SESSION_STREAK_QUOTA}, chat_cards_last_utc_day, chat_cards_count_on_last_utc_day`;

function isMissingColumnError(
  err: PostgrestError | null,
  column: string,
): boolean {
  return Boolean(
    err &&
      err.code === "42703" &&
      typeof err.message === "string" &&
      err.message.includes(column),
  );
}

/**
 * Legge `public.users`. Se la colonna `chat_draw_session_id` non esiste ancora in DB
 * (migrazione `sql/chat-draw-session-id.sql` non applicata), ripete la select senza
 * quella colonna e imposta `hasChatDrawSessionColumn: false` per evitare update che falliscono.
 */
async function fetchUserRowForChat(
  supabase: ReturnType<typeof getChatEndpointSupabaseAdmin>,
  userId: string,
): Promise<{
  data: UserRow | null;
  error: PostgrestError | null;
  hasChatDrawSessionColumn: boolean;
  hasChatMessagesSinceLastCardColumn: boolean;
  hasChatFreeQuotaSinceColumn: boolean;
  hasChatDailyCardsColumn: boolean;
}> {
  let hasFreeQuotaSinceColumn = true;
  let hasChatDailyCardsColumn = true;
  let full = await supabase
    .from("users")
    .select(USER_ROW_SELECT_WITH_DAILY_CARDS)
    .eq("id", userId)
    .maybeSingle();

  if (
    full.error &&
    isMissingColumnError(full.error, "chat_cards_last_utc_day")
  ) {
    hasChatDailyCardsColumn = false;
    full = await supabase
      .from("users")
      .select(USER_ROW_SELECT_WITH_SESSION_STREAK_QUOTA)
      .eq("id", userId)
      .maybeSingle();
  }

  if (
    full.error &&
    isMissingColumnError(full.error, "chat_free_quota_since")
  ) {
    hasFreeQuotaSinceColumn = false;
    full = await supabase
      .from("users")
      .select(USER_ROW_SELECT_WITH_SESSION_AND_STREAK)
      .eq("id", userId)
      .maybeSingle();
  }

  if (
    full.error &&
    isMissingColumnError(full.error, "chat_messages_since_last_card")
  ) {
    const withSession = await supabase
      .from("users")
      .select(USER_ROW_SELECT_WITH_SESSION)
      .eq("id", userId)
      .maybeSingle();
    if (
      withSession.error &&
      !isMissingColumnError(withSession.error, "chat_draw_session_id")
    ) {
      return {
        data: null,
        error: withSession.error,
        hasChatDrawSessionColumn: true,
        hasChatMessagesSinceLastCardColumn: false,
        hasChatFreeQuotaSinceColumn: hasFreeQuotaSinceColumn,
        hasChatDailyCardsColumn: false,
      };
    }
    if (
      withSession.error &&
      isMissingColumnError(withSession.error, "chat_draw_session_id")
    ) {
      const base = await supabase
        .from("users")
        .select(USER_ROW_SELECT_BASE)
        .eq("id", userId)
        .maybeSingle();
      if (base.error) {
        return {
          data: null,
          error: base.error,
          hasChatDrawSessionColumn: false,
          hasChatMessagesSinceLastCardColumn: false,
          hasChatFreeQuotaSinceColumn: false,
          hasChatDailyCardsColumn: false,
        };
      }
      return {
        data: base.data
          ? ({
              ...base.data,
              chat_draw_session_id: null,
              chat_messages_since_last_card: 0,
              chat_free_quota_since: null,
            } as UserRow)
          : null,
        error: null,
        hasChatDrawSessionColumn: false,
        hasChatMessagesSinceLastCardColumn: false,
        hasChatFreeQuotaSinceColumn: false,
        hasChatDailyCardsColumn: false,
      };
    }
    return {
      data: withSession.data
        ? ({
            ...withSession.data,
            chat_messages_since_last_card: 0,
            chat_free_quota_since: null,
          } as UserRow)
        : null,
      error: null,
      hasChatDrawSessionColumn: true,
      hasChatMessagesSinceLastCardColumn: false,
      hasChatFreeQuotaSinceColumn: hasFreeQuotaSinceColumn,
      hasChatDailyCardsColumn: false,
    };
  }

  if (full.error && !isMissingColumnError(full.error, "chat_draw_session_id")) {
    return {
      data: null,
      error: full.error,
      hasChatDrawSessionColumn: true,
      hasChatMessagesSinceLastCardColumn: true,
      hasChatFreeQuotaSinceColumn: hasFreeQuotaSinceColumn,
      hasChatDailyCardsColumn,
    };
  }

  if (full.error && isMissingColumnError(full.error, "chat_draw_session_id")) {
    const base = await supabase
      .from("users")
      .select(USER_ROW_SELECT_BASE)
      .eq("id", userId)
      .maybeSingle();
    if (base.error) {
      return {
        data: null,
        error: base.error,
        hasChatDrawSessionColumn: false,
        hasChatMessagesSinceLastCardColumn: false,
        hasChatFreeQuotaSinceColumn: false,
        hasChatDailyCardsColumn: false,
      };
    }
    return {
      data: base.data
        ? ({
            ...base.data,
            chat_draw_session_id: null,
            chat_messages_since_last_card: 0,
            chat_free_quota_since: null,
          } as UserRow)
        : null,
      error: null,
      hasChatDrawSessionColumn: false,
      hasChatMessagesSinceLastCardColumn: false,
      hasChatFreeQuotaSinceColumn: false,
      hasChatDailyCardsColumn: false,
    };
  }

  return {
    data: full.data as UserRow | null,
    error: null,
    hasChatDrawSessionColumn: true,
    hasChatMessagesSinceLastCardColumn: true,
    hasChatFreeQuotaSinceColumn: hasFreeQuotaSinceColumn,
    hasChatDailyCardsColumn,
  };
}

/** Data odierna in UTC come YYYY-MM-DD */
function utcDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Giorni solari UTC tra anchor e oggi (0 = stesso giorno dell’anchor). */
function utcCalendarDaysBetween(anchorYmd: string, todayYmd: string): number {
  const a = Date.parse(`${anchorYmd}T00:00:00.000Z`);
  const t = Date.parse(`${todayYmd}T00:00:00.000Z`);
  return Math.round((t - a) / 86400000);
}

type AcquisitionInput = {
  source_id?: string;
  country_id?: string;
  variant_type?: string;
};

function readAcquisitionFromBody(body: unknown): AcquisitionInput {
  if (!body || typeof body !== "object") return {};
  const b = body as Record<string, unknown>;
  const nested =
    b.acquisition && typeof b.acquisition === "object" && b.acquisition !== null
      ? (b.acquisition as Record<string, unknown>)
      : {};
  const pick = (key: string): string | undefined => {
    const v = b[key] ?? nested[key];
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  return {
    source_id: pick("source_id"),
    country_id: pick("country_id"),
    variant_type: pick("variant_type") ?? pick("funnel"),
  };
}

async function firstTouchProfilePatchAsync(
  supabaseAdmin: ReturnType<typeof getChatEndpointSupabaseAdmin>,
  row: UserRow,
  acq: AcquisitionInput,
): Promise<Partial<Pick<UserRow, "variant_type" | "source_id" | "country_id">>> {
  const patch: Partial<Pick<UserRow, "variant_type" | "source_id" | "country_id">> =
    {};
  if (!row.variant_type?.trim()) {
    patch.variant_type = await resolveInitialVariant(supabaseAdmin, {
      explicit: acq.variant_type,
      country_id: acq.country_id ?? row.country_id,
      source_id: acq.source_id ?? row.source_id,
    });
  }
  if (!row.source_id?.trim() && acq.source_id?.trim()) {
    patch.source_id = acq.source_id.trim();
  }
  if (!row.country_id?.trim() && acq.country_id?.trim()) {
    patch.country_id = acq.country_id.trim();
  }
  return patch;
}

type MessageRow = {
  role: string;
  content: string;
  created_at?: string;
};

type TarotCardPayload = { name: string; image: string; displayName: string };

/** Nome file in `public/cards/` (come sul disco; slug resta per prompt / UI). */
const TAROT_DECK_FILES: { slug: string; file: string }[] = [
  { slug: "the-fool", file: "Fool.jpg" },
  { slug: "the-magician", file: "Magician.jpg" },
  { slug: "the-high-priestess", file: "High_Priestess.jpg" },
  { slug: "the-empress", file: "Empress.jpg" },
  { slug: "the-emperor", file: "Emperor.jpg" },
  { slug: "the-hierophant", file: "Hierophant.jpg" },
  { slug: "the-lovers", file: "Lovers.jpg" },
  { slug: "the-chariot", file: "Chariot.jpg" },
  { slug: "strength", file: "Strength.jpg" },
  { slug: "the-hermit", file: "Hermit.jpg" },
  { slug: "wheel-of-fortune", file: "Wheel_of_Fortune.jpg" },
  { slug: "justice", file: "Justice.jpg" },
  { slug: "the-hanged-man", file: "Hanged_Man.jpg" },
  { slug: "death", file: "Death.jpg" },
  { slug: "temperance", file: "Temperance.jpg" },
  { slug: "the-devil", file: "Devil.jpg" },
  { slug: "the-tower", file: "Tower.jpg" },
  { slug: "the-star", file: "Star.jpg" },
  { slug: "the-moon", file: "Moon.jpg" },
  { slug: "the-sun", file: "Sun.jpg" },
  { slug: "judgement", file: "Judgement.jpg" },
  { slug: "the-world", file: "World.jpg" },
];

function generateTarotCard(
  locale: AppLocale,
  excludeSlug?: string | null,
): TarotCardPayload[] {
  let pool = TAROT_DECK_FILES;
  if (excludeSlug) {
    const filtered = TAROT_DECK_FILES.filter((c) => c.slug !== excludeSlug);
    if (filtered.length > 0) pool = filtered;
  }
  const randomIndex = Math.floor(Math.random() * pool.length);
  const selected = pool[randomIndex]!;
  const displayName = tarotDisplayNameForSlug(selected.slug, locale);
  return [
    {
      name: selected.slug,
      image: `/cards/${selected.file}`,
      displayName,
    },
  ];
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
        source_id: string | null;
        country_id: string | null;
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
  const token = parseBearerToken(req.headers.get("authorization"));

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
  console.log("USER ID 👉", userId);
  let userMessage: string;
  let locale: AppLocale = FALLBACK_LOCALE;
  let acquisition: AcquisitionInput = {};
  let clientFirstName = "";
  let chatSessionId: string | null = null;
  let sessionCardCount = 0;
  try {
    const body = await req.json();
    console.log("API BODY 👉", body);
    acquisition = readAcquisitionFromBody(body);
    const localeRaw = (body as { locale?: unknown }).locale;
    locale =
      typeof localeRaw === "string" ? normalizeLocale(localeRaw) : FALLBACK_LOCALE;
    const message =
      typeof (body as { message?: unknown }).message === "string"
        ? (body as { message: string }).message.trim()
        : "";
    const ufn = (body as { userFirstName?: unknown }).userFirstName;
    if (typeof ufn === "string" && ufn.trim()) {
      clientFirstName = ufn.trim().slice(0, 48);
    }
    const csid = (body as { chatSessionId?: unknown }).chatSessionId;
    if (typeof csid === "string" && csid.trim().length > 0) {
      chatSessionId = csid.trim().slice(0, 128);
    }
    const rawScc = (body as { sessionCardCount?: unknown }).sessionCardCount;
    sessionCardCount = typeof rawScc === "number" && rawScc >= 0 ? Math.floor(rawScc) : 0;
    if (!message) {
      console.log("[TRACKING]", undefined);
      return NextResponse.json({ error: "message required" }, { status: 400 });
    }
    userMessage =
      message === "**INIT**" ? "Inizia la lettura" : message;
  } catch (error) {
    console.error("[chat API] error reading user:", error);
    console.log("[TRACKING]", undefined);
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
          source_id: trackingData.source_id,
          country_id: trackingData.country_id,
          created_at: new Date().toISOString(),
        });
        if (error) throw error;
      } catch {
        // ignore
      }
    })();
  };

  let variant_type: FunnelVariant;
  let profile: UserRow;
  /** `false` se in Supabase manca ancora la colonna `chat_draw_session_id` (vedi sql/chat-draw-session-id.sql). */
  let dbHasChatDrawSessionColumn = true;
  /** `false` se manca `chat_messages_since_last_card` (vedi sql/chat-messages-since-last-card.sql). */
  let dbHasChatMessagesSinceLastCardColumn = true;
  /** `false` se manca `chat_free_quota_since` (vedi sql/chat-free-quota-since.sql). */
  let dbHasChatFreeQuotaSinceColumn = true;
  /** `false` se mancano `chat_cards_*` (vedi sql/chat-cards-daily-utc.sql). */
  let dbHasChatDailyCardsColumn = true;

  if (!isGuest) {
    console.log("[chat API] before users query");
    const {
      data: firstUserRow,
      error: firstUserErr,
      hasChatDrawSessionColumn: col1,
      hasChatMessagesSinceLastCardColumn: col1streak,
      hasChatFreeQuotaSinceColumn: col1quota,
      hasChatDailyCardsColumn: col1daily,
    } = await fetchUserRowForChat(supabase, userId);
    dbHasChatDrawSessionColumn = col1;
    dbHasChatMessagesSinceLastCardColumn = col1streak;
    dbHasChatFreeQuotaSinceColumn = col1quota;
    dbHasChatDailyCardsColumn = col1daily;
    if (!col1) {
      console.warn(
        "[chat API] users.chat_draw_session_id missing — run sql/chat-draw-session-id.sql in Supabase (chat works; session-based card dedup disabled until then).",
      );
    }
    if (!col1quota) {
      console.warn(
        "[chat API] users.chat_free_quota_since missing — run sql/chat-free-quota-since.sql (limite 10 messaggi conta tutto il giorno UTC).",
      );
    }
    if (!col1daily) {
      console.warn(
        "[chat API] users.chat_cards_last_utc_day missing — run sql/chat-cards-daily-utc.sql (limite 2 carte/giorno giorni 1–2 disabilitato fino ad allora).",
      );
    }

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
      const initialVariant = await resolveInitialVariant(supabase, {
        explicit: acquisition.variant_type,
        country_id: acquisition.country_id,
        source_id: acquisition.source_id,
      });
      const insertPayload: {
        id: string;
        plan: string;
        message_count: number;
        cards_shown: number;
        email?: string;
        variant_type: string;
        source_id?: string;
        country_id?: string;
      } = {
        id: userId,
        plan: "free",
        message_count: 0,
        cards_shown: 0,
        variant_type: initialVariant,
      };
      if (authUser?.email) {
        insertPayload.email = authUser.email;
      }
      if (acquisition.source_id?.trim()) {
        insertPayload.source_id = acquisition.source_id.trim();
      }
      if (acquisition.country_id?.trim()) {
        insertPayload.country_id = acquisition.country_id.trim();
      }
      await supabase.from("users").upsert(insertPayload, {
        onConflict: "id",
      });
    }

    let {
      data: userRow,
      error: secondUserErr,
      hasChatDrawSessionColumn: col2,
      hasChatMessagesSinceLastCardColumn: col2streak,
      hasChatFreeQuotaSinceColumn: col2quota,
      hasChatDailyCardsColumn: col2daily,
    } = await fetchUserRowForChat(supabase, userId);
    dbHasChatDrawSessionColumn = col2;
    dbHasChatMessagesSinceLastCardColumn = col2streak;
    dbHasChatFreeQuotaSinceColumn = col2quota;
    dbHasChatDailyCardsColumn = col2daily;

    console.log("[chat API] users query result:", userRow);
    console.error("[chat API] users query error:", secondUserErr);
    console.error("[chat API] secondUserErr:", secondUserErr);

    console.log("USER ROW 👉", userRow);
    if (secondUserErr || !userRow) {
      await new Promise((r) => setTimeout(r, 400));
      const retrySelect = await fetchUserRowForChat(supabase, userId);
      console.log("[chat API] users query result:", retrySelect.data);
      console.error("[chat API] users query error:", retrySelect.error);
      userRow = retrySelect.data;
      secondUserErr = retrySelect.error;
      dbHasChatDrawSessionColumn = retrySelect.hasChatDrawSessionColumn;
      dbHasChatMessagesSinceLastCardColumn =
        retrySelect.hasChatMessagesSinceLastCardColumn;
      dbHasChatFreeQuotaSinceColumn = retrySelect.hasChatFreeQuotaSinceColumn;
      dbHasChatDailyCardsColumn = retrySelect.hasChatDailyCardsColumn;
      console.error("[chat API] secondUserErr:", secondUserErr);
    }

    if (secondUserErr || !userRow) {
      console.error("[chat API] DB ERROR:", secondUserErr);
      console.log("[chat API] USER DATA:", userRow);
      console.error("[chat API] ERROR: read user");
      console.log("[TRACKING]", JSON.stringify(trackingData));
      return NextResponse.json(
        { error: "Failed to read user" },
        { status: 500 },
      );
    }

    console.log("[chat API] after users query");
    let merged = userRow as UserRow;
    const patch = await firstTouchProfilePatchAsync(supabase, merged, acquisition);
    if (Object.keys(patch).length > 0) {
      const { error: patchErr } = await supabase
        .from("users")
        .update(patch)
        .eq("id", userId);
      if (patchErr) {
        console.error("[chat API] ERROR: profile acquisition patch", patchErr);
      } else {
        merged = { ...merged, ...patch };
      }
    }
    profile = merged;
    variant_type = normalizeVariantType(profile.variant_type);
  } else {
    profile = {
      id: userId,
      plan: "free",
      cards_shown: 0,
      last_topic: null,
      last_timeframe: null,
      last_card_name: null,
      chat_draw_session_id: null,
      source_id: null,
      country_id: null,
      variant_type: null,
      funnel_anchor_date: null,
      funnel_d1_card_count: null,
      chat_free_quota_since: null,
    };
    variant_type = normalizeVariantType(acquisition.variant_type);
  }

  if (!isGuest) {
    const todayUtcForAnchor = utcDateString(new Date());
    let mergedProfile = profile as UserRow;
    if (!mergedProfile.funnel_anchor_date) {
      const d1Cards = Math.min(3, mergedProfile.cards_shown ?? 0);
      const { error: anchErr } = await supabase
        .from("users")
        .update({
          funnel_anchor_date: todayUtcForAnchor,
          funnel_d1_card_count: d1Cards,
        })
        .eq("id", userId);
      if (!anchErr) {
        mergedProfile = {
          ...mergedProfile,
          funnel_anchor_date: todayUtcForAnchor,
          funnel_d1_card_count: d1Cards,
        };
      }
    }
    profile = mergedProfile;
  }

  trackingData = {
    userId,
    variant_type,
    timestamp: Date.now(),
    cards_shown: null as number | null,
    paywall_seen: false,
    converted: false,
    source_id: !isGuest ? profile.source_id ?? null : null,
    country_id: !isGuest ? profile.country_id ?? null : null,
  };

  const plan = profile.plan ?? "free";
  const prevCount = profile.cards_shown ?? 0;

  const todayUtc = utcDateString(new Date());
  let funnelAnchor: string | null = !isGuest ? profile.funnel_anchor_date : null;
  let visitDayOffset =
    !isGuest && funnelAnchor
      ? Math.max(0, utcCalendarDaysBetween(funnelAnchor, todayUtc))
      : 0;

  /**
   * Anchor vecchio (≥4° giorno calendario) ma nessun messaggio in chat: reset funnel a oggi
   * (account mai usato davvero o DB di test) così il login non va subito in paywall.
   */
  if (plan === "free" && !isGuest && funnelAnchor && visitDayOffset >= 3) {
    const { count: msgCount } = await supabase
      .from("messages")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId);
    if ((msgCount ?? 0) === 0) {
      const { error: reErr } = await supabase
        .from("users")
        .update({
          funnel_anchor_date: todayUtc,
          funnel_d1_card_count: 0,
        })
        .eq("id", userId);
      if (!reErr) {
        profile = {
          ...profile,
          funnel_anchor_date: todayUtc,
          funnel_d1_card_count: 0,
        };
        funnelAnchor = todayUtc;
        visitDayOffset = 0;
        console.log("[chat API] funnel reactivated (no messages, old anchor)");
      }
    }
  }

  /** Giorno 0 = primo giorno UTC (3 carte o 10 assistenti); 1–2 = visite 2–3 (5 assistenti/giorno UTC); ≥3 = visita 4+ paywall diretto. */
  const isFunnelDay1 = visitDayOffset === 0 && !isGuest;

  const funnelD1Cards = profile.funnel_d1_card_count ?? 0;
  const totalCardsShown = profile.cards_shown ?? 0;

  /** Diagnostica: perché il paywall non scatta pur con contatori alti (vedi sql/debug-paywall-checks.sql). */
  if (!isGuest && (totalCardsShown >= 3 || funnelD1Cards >= 3)) {
    if (plan !== "free") {
      console.log("[FLOW] PAYWALL bypass: users.plan=", plan, userId);
    } else if (!funnelAnchor) {
      console.warn(
        "[FLOW] PAYWALL: funnel_anchor_date null but counters>=3 — applying 3-card gate below",
        userId,
      );
    }
  }

  /** Limite 10 assistenti: solo messaggi dopo login (nuovo chatSessionId vs DB). */
  let freeQuotaSinceIso: string | null = profile.chat_free_quota_since ?? null;
  const isNewAuthSessionForQuota =
    !isGuest &&
    chatSessionId != null &&
    (profile.chat_draw_session_id ?? null) !== chatSessionId;

  if (isNewAuthSessionForQuota && dbHasChatFreeQuotaSinceColumn) {
    const nowIso = new Date().toISOString();
    const quotaPatch: {
      chat_free_quota_since: string;
      chat_draw_session_id?: string;
    } = { chat_free_quota_since: nowIso };
    if (dbHasChatDrawSessionColumn && chatSessionId) {
      quotaPatch.chat_draw_session_id = chatSessionId;
    }
    const { error: quotaPatchErr } = await supabase
      .from("users")
      .update(quotaPatch)
      .eq("id", userId);
    if (!quotaPatchErr) {
      profile = { ...profile, ...quotaPatch };
      freeQuotaSinceIso = nowIso;
    }
  }
  if (!dbHasChatFreeQuotaSinceColumn) {
    freeQuotaSinceIso = null;
  }

  if (plan === "free" && !isGuest) {
    /**
     * Limite 3 carte (free): NON dipende da funnel_anchor (se manca, resta comunque bloccato).
     */
    if (funnelD1Cards >= 3 || totalCardsShown >= 3) {
      trackingData.paywall_seen = true;
      persistExperimentTracking();
      console.log("[TRACKING]", JSON.stringify(trackingData));
      console.log(
        "[FLOW] PAYWALL free 3 cards (d1:",
        funnelD1Cards,
        "shown:",
        totalCardsShown,
        "offset:",
        visitDayOffset,
        ")",
      );
      return NextResponse.json({ type: "PAYWALL", reply: null, cards: [] });
    }

    if (!funnelAnchor) {
      console.warn(
        "[FLOW] paywall day limits skipped: funnel_anchor_date null (user still in thread)",
        userId,
      );
    } else {
      /** Visita 4ª (e oltre): paywall immediato. */
      if (visitDayOffset >= 3) {
        trackingData.paywall_seen = true;
        persistExperimentTracking();
        console.log("[TRACKING]", JSON.stringify(trackingData));
        console.log("[FLOW] PAYWALL visit>=4 offset", visitDayOffset);
        return NextResponse.json({ type: "PAYWALL", reply: null, cards: [] });
      }

      /** Giorno 0: 10 messaggi assistente (stesso giorno UTC dell’anchor); dopo login solo da `chat_free_quota_since`. */
      if (visitDayOffset === 0) {
        const assistOnDay = await countAssistantMessagesOnUtcDaySince(
          supabase,
          userId,
          funnelAnchor,
          freeQuotaSinceIso,
        );
        if (assistOnDay >= FREE_CHAT_ASSISTANT_LIMIT_ANCHOR_DAY) {
          trackingData.paywall_seen = true;
          persistExperimentTracking();
          console.log("[TRACKING]", JSON.stringify(trackingData));
          console.log(
            "[FLOW] PAYWALL day1 assist only:",
            assistOnDay,
            "freeQuotaSince:",
            freeQuotaSinceIso,
          );
          return NextResponse.json({ type: "PAYWALL", reply: null, cards: [] });
        }
      }

      /** Visite 2–3 (offset 1–2): limite messaggi assistente nel giorno UTC corrente. */
      if (visitDayOffset === 1 || visitDayOffset === 2) {
        const assistToday = await countAssistantMessagesOnUtcDaySince(
          supabase,
          userId,
          todayUtc,
          freeQuotaSinceIso,
        );
        if (assistToday >= FREE_CHAT_ASSISTANT_LIMIT_VISIT_DAY_1_2) {
          trackingData.paywall_seen = true;
          persistExperimentTracking();
          console.log("[TRACKING]", JSON.stringify(trackingData));
          console.log(
            "[FLOW] PAYWALL visit2-3 (assist today:",
            assistToday,
            "offset:",
            visitDayOffset,
            "freeQuotaSince:",
            freeQuotaSinceIso,
            ")",
          );
          return NextResponse.json({ type: "PAYWALL", reply: null, cards: [] });
        }
      }
    }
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

  /** Solo regex: deve coincidere col client (`computeWillDrawCard` / typing indicator). */
  const topicForCard = detectTopic(userMessage);
  let topic = topicForCard;
  if (
    topic === null &&
    prevCount > 0 &&
    isMeaningfulMessage &&
    !hasStopWord
  ) {
    topic = (await detectSemanticContext(userMessage)) ?? null;
  }

  const timeframe = detectTimeframe(userMessage);
  const currentContext = {
    topic,
    timeframe,
  };

  const assistantRows = (historyRows ?? []).filter(
    (m) => m.role === "assistant" && typeof m.content === "string",
  ) as { role: string; content: string }[];
  const assistantCountBefore = assistantRows.length;
  const historyLen = (historyRows ?? []).length;
  const lastAssistantContent =
    assistantRows.length > 0
      ? assistantRows[assistantRows.length - 1]!.content
      : null;

  /**
   * Stessa sessione browser: escludi l’ultima carta dal sorteggio.
   * Nuovo login: client invia chatSessionId diverso da quello salvato → non escludere (stessa carta può uscire di nuovo).
   * Client legacy senza chatSessionId: escludi sempre se c’è last_card_name.
   * Se in DB non c’è ancora chat_draw_session_id (prima sync), non è “nuovo login” → escludi.
   */
  const storedSessionId = profile.chat_draw_session_id ?? null;
  const forceFirstMessageInNewSession =
    !isGuest &&
    chatSessionId != null &&
    (storedSessionId == null || storedSessionId !== chatSessionId);
  const msgsSince = profile.chat_messages_since_last_card ?? 0;

  const cardsDrawnTodayUtc =
    !isGuest && dbHasChatDailyCardsColumn
      ? profile.chat_cards_last_utc_day === todayUtc
        ? (profile.chat_cards_count_on_last_utc_day ?? 0)
        : 0
      : 0;

  const willDraw = computeWillDrawCard({
    isGuest,
    userMessage,
    topicRegex: topicForCard,
    topicForSession: topic,
    timeframe,
    prevCount,
    plan,
    funnelAnchorDate: funnelAnchor,
    visitDayOffset,
    lastTopic: lastContext.topic,
    lastTimeframe: lastContext.timeframe,
    assistantCountBefore,
    historyLen,
    lastAssistantContent,
    forceFirstMessageInNewSession,
    userMessagesSinceLastCard: msgsSince,
    cardsDrawnTodayUtc,
  });
  const isNewBrowserSessionAfterReLogin =
    !isGuest &&
    chatSessionId != null &&
    storedSessionId != null &&
    storedSessionId !== chatSessionId;
  const excludeSlug: string | null =
    willDraw &&
    !isGuest &&
    Boolean(profile.last_card_name) &&
    !isNewBrowserSessionAfterReLogin
      ? profile.last_card_name
      : null;

  /** Regole piano: basic cap 1 carta per sessione; premium progressivo fino a 3. */
  let planWillDraw = willDraw;
  let preCardMessage: string | null = null;
  if (!isGuest) {
    if (plan === "basic") {
      if (sessionCardCount >= 1) planWillDraw = false;
    } else if (plan === "premium") {
      if (sessionCardCount >= 3) {
        planWillDraw = false;
      } else if (sessionCardCount === 1 && msgsSince >= 5) {
        planWillDraw = true;
        preCardMessage = "Siento que hay otra capa que aún no se ha mostrado…";
      } else if (sessionCardCount === 2 && msgsSince >= 6) {
        planWillDraw = true;
        preCardMessage = "Hay algo más profundo que empieza a tomar forma…";
      }
      // sessionCardCount === 0: willDraw normale (prima carta)
    }
  }

  /** Carte solo con utente autenticato (mai in modalità ospite / senza JWT valido). */
  const cards: TarotCardPayload[] =
    planWillDraw && !isGuest ? generateTarotCard(locale, excludeSlug) : [];

  const hasCard = Array.isArray(cards) && cards.length > 0;
  /** Allineato alla carta effettivamente pescata (non solo a `willDraw`, utile se la generazione fallisse). */
  const firstCardInSession =
    hasCard && (prevCount < 3 || forceFirstMessageInNewSession);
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

  if (
    !isGuest &&
    (hasCard ||
      currentContext.topic !== null ||
      currentContext.timeframe !== null ||
      chatSessionId)
  ) {
    console.log("[chat API] before update cards");
    const updatePayload: {
      cards_shown?: number;
      last_topic?: string | null;
      last_timeframe?: string | null;
      last_card_name?: string | null;
      funnel_d1_card_count?: number;
      chat_draw_session_id?: string;
    } = {};
    /**
     * NON aggiornare qui cards_shown / last_card_name / funnel_d1_card_count: prima venivano
     * scritti prima di OpenAI e dell’insert messaggi — se l’API falliva o il client non mostrava
     * la risposta, il limite 3 carte risultava consumato senza un turno completato.
     * I contatori carta si aggiornano solo dopo insert messaggi riuscito (vedi sotto).
     */
    if (currentContext.topic !== null) {
      updatePayload.last_topic = currentContext.topic;
    }
    if (currentContext.timeframe !== null) {
      updatePayload.last_timeframe = currentContext.timeframe;
    }
    if (chatSessionId && dbHasChatDrawSessionColumn) {
      updatePayload.chat_draw_session_id = chatSessionId;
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

  const bridgeTowardNextCardDraw =
    !isGuest &&
    !hasCard &&
    prevCount >= 1 &&
    msgsSince < MAX_USER_MESSAGES_WITHOUT_NEW_CARD;

  let systemPrompt = buildChatSystemPrompt({
    plan,
    historyLength: openaiMessages.length,
    variant_type,
    /** Fase intro (4–8 frasi circa) finché non parte il tiro; al primo tiro evita risposte troppo corte. */
    introPhase: prevCount === 0 && !willDraw,
    /** Prime tre carte in sessione, oppure primo messaggio dopo login (sessione nuova): interpretazione sostanziosa. */
    firstCardInSession,
    /** Evita che STRICT/CORE spingano «solo domanda timeframe» al posto dell’interpretazione. */
    cardDrawnThisTurn: hasCard,
    /** Tra un tiro e l’altro (max due messaggi senza carta): orientare il dialogo verso il prossimo tiro. */
    bridgeTowardNextCardDraw,
    locale,
    isGuest,
    ...(clientFirstName ? { clientFirstName } : {}),
  });
  const healthKind = classifyChatHealthMessage(userMessage);
  if (healthKind) {
    systemPrompt = `${getChatHealthSystemPrefix(locale, healthKind)}\n\n${systemPrompt}`;
  }
  if (hasCard && cards[0]?.name) {
    const c0 = cards[0]!;
    systemPrompt = `${systemPrompt}\n\n${getCardLockBlock(locale, c0.displayName, c0.name)}`;
  } else if (!hasCard && profile.last_card_name) {
    const lastDn = tarotDisplayNameForSlug(profile.last_card_name, locale);
    systemPrompt = `${systemPrompt}\n\n${getContinueSameCardBlock(locale, lastDn, profile.last_card_name)}`;
  }
console.log("SYSTEM PROMPT 👉", systemPrompt);
  console.log("[FLOW] before OpenAI");
  const ai = await callOpenAIChat({
    systemPrompt,
    messages: [...openaiMessages, { role: "user" as const, content: userMessage }],
    ...(firstCardInSession
      ? { maxTokens: 1600, temperature: 0.55 }
      : {}),
  });

  console.log("[FLOW] after OpenAI");
  if (!ai.ok) {
    console.log("[TRACKING]", JSON.stringify(trackingData));
    return NextResponse.json(
      { error: ai.error },
      { status: ai.status },
    );
  }

  let reply = sanitizeTarotAssistantReply(ai.content);
  const slugForEnforce =
    hasCard && cards[0]?.name
      ? cards[0].name
      : !isGuest && profile.last_card_name
        ? profile.last_card_name
        : null;
  if (slugForEnforce) {
    const canonical = tarotDisplayNameForSlug(slugForEnforce, locale);
    reply = replaceMinorArcanaWithDrawnCard(reply, canonical);
    reply = enforceDrawnCardNameInReply(reply, slugForEnforce, locale);
  }
  /** Prefisso “le carte entrano in gioco” sulla prima carta in sessione (anche al primo messaggio se prevCount===0). */
  const firstCardAfterIntro =
    hasCard && prevCount === 0 && assistantCountBefore === 0;
  if (firstCardAfterIntro) {
    reply = tChat(locale, "cardIntroPrefix") + reply;
  }
  reply = appendChatContinuationIfMissing(reply, locale, Boolean(slugForEnforce));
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

  /** Allineato al DB: se l’update contatori fallisce, il client non deve avanzare cardsShown in memoria. */
  let cardsShownForSync = nextCount;
  let cardCountersUpdateOk = true;
  if (!isGuest && hasCard) {
    const cardUpdate: {
      cards_shown: number;
      last_card_name: string | null;
      funnel_d1_card_count?: number;
      chat_messages_since_last_card?: number;
      chat_cards_last_utc_day?: string;
      chat_cards_count_on_last_utc_day?: number;
    } = {
      cards_shown: nextCount,
      last_card_name: cards[0]?.name ?? null,
    };
    if (isFunnelDay1) {
      cardUpdate.funnel_d1_card_count =
        (profile.funnel_d1_card_count ?? 0) + 1;
    }
    if (dbHasChatMessagesSinceLastCardColumn) {
      cardUpdate.chat_messages_since_last_card = 0;
    }
    if (
      dbHasChatDailyCardsColumn &&
      plan === "free" &&
      (visitDayOffset === 1 || visitDayOffset === 2)
    ) {
      cardUpdate.chat_cards_last_utc_day = todayUtc;
      cardUpdate.chat_cards_count_on_last_utc_day = cardsDrawnTodayUtc + 1;
    }
    const { error: cardUpErr } = await supabase
      .from("users")
      .update(cardUpdate)
      .eq("id", userId);
    if (cardUpErr) {
      /** Messaggi già in DB: non 500 (evita doppio invio lato client); contatore da verificare lato ops. */
      console.error("[chat API] ERROR: update card counters after save", cardUpErr);
      cardsShownForSync = prevCount;
      cardCountersUpdateOk = false;
    }
  } else if (!isGuest && !hasCard && dbHasChatMessagesSinceLastCardColumn) {
    const { error: streakErr } = await supabase
      .from("users")
      .update({ chat_messages_since_last_card: msgsSince + 1 })
      .eq("id", userId);
    if (streakErr) {
      console.error(
        "[chat API] ERROR: update chat_messages_since_last_card after save",
        streakErr,
      );
    }
  }

  trackingData.cards_shown = cardsShownForSync;

  console.log("[chat API] SUCCESS RESPONSE");
  trackingData.converted = false;
  persistExperimentTracking();
  console.log("[TRACKING]", JSON.stringify(trackingData));
  console.log("[FLOW] before MESSAGE return");
  const mergedLastTopic =
    currentContext.topic !== null
      ? currentContext.topic
      : profile.last_topic ?? null;
  const mergedLastTimeframe =
    currentContext.timeframe !== null
      ? currentContext.timeframe
      : profile.last_timeframe ?? null;

  const syncUserMessagesSinceLastCard =
    !isGuest && dbHasChatMessagesSinceLastCardColumn
      ? hasCard
        ? 0
        : msgsSince + 1
      : msgsSince;
  const syncChatDrawSessionIdFromDb =
    chatSessionId ?? profile.chat_draw_session_id ?? null;

  let syncCardsDrawnTodayUtc = cardsDrawnTodayUtc;
  if (
    !isGuest &&
    dbHasChatDailyCardsColumn &&
    hasCard &&
    plan === "free" &&
    (visitDayOffset === 1 || visitDayOffset === 2)
  ) {
    syncCardsDrawnTodayUtc = cardsDrawnTodayUtc + 1;
  }

  let mergedFunnelD1 = profile.funnel_d1_card_count ?? 0;
  if (!isGuest && hasCard && isFunnelDay1 && cardCountersUpdateOk) {
    mergedFunnelD1 = mergedFunnelD1 + 1;
  }

  let nextMessagePaywall = false;
  if (!isGuest && plan === "free") {
    nextMessagePaywall = await computeNextMessagePaywallLocked(
      supabase,
      userId,
      {
        plan,
        funnelAnchorDate: funnelAnchor,
        visitDayOffset,
        cardsShown: cardsShownForSync,
        funnelD1CardCount: mergedFunnelD1,
        freeQuotaSinceIso: dbHasChatFreeQuotaSinceColumn
          ? freeQuotaSinceIso
          : null,
      },
    );
  }

  return NextResponse.json({
    type: "MESSAGE",
    reply,
    cards: isGuest ? [] : cards,
    ...(preCardMessage ? { preCardMessage } : {}),
    ...(isGuest
      ? {}
      : {
          chatSync: {
            cardsShown: cardsShownForSync,
            lastTopic: mergedLastTopic,
            lastTimeframe: mergedLastTimeframe,
            plan,
            visitDayOffset,
            funnelAnchorDate: funnelAnchor,
            historyLen: historyLen + 2,
            assistantCount: assistantCountBefore + 1,
            userMessagesSinceLastCard: syncUserMessagesSinceLastCard,
            chatDrawSessionIdFromDb: syncChatDrawSessionIdFromDb,
            cardsDrawnTodayUtc: syncCardsDrawnTodayUtc,
            nextMessagePaywall,
          },
        }),
  });
}
