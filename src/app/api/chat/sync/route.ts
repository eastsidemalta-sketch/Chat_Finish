import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import type { ChatSyncPayload } from "@/lib/chat-endpoint/compute-will-draw-card";
import { getChatEndpointSupabaseAdmin } from "@/lib/chat-endpoint/supabase-admin";

export const runtime = "nodejs";

function parseBearerToken(authHeader: string | null): string | null {
  if (!authHeader?.trim()) return null;
  const raw = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!raw || raw === "undefined" || raw === "null") return null;
  return raw;
}

function utcDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function utcCalendarDaysBetween(anchorYmd: string, todayYmd: string): number {
  const a = Date.parse(`${anchorYmd}T00:00:00.000Z`);
  const t = Date.parse(`${todayYmd}T00:00:00.000Z`);
  return Math.round((t - a) / 86400000);
}

/**
 * Stato allineato a `chatSync` del POST /api/chat — per idratare il client dopo login
 * (evita mismatch typing “carta” vs `cards_shown` reale nel DB).
 */
export async function GET(req: Request) {
  const token = parseBearerToken(req.headers.get("authorization"));
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseAuth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
    },
  );

  const {
    data: { user },
    error: authErr,
  } = await supabaseAuth.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getChatEndpointSupabaseAdmin();

  const { data: row, error: rowErr } = await supabase
    .from("users")
    .select(
      "plan, cards_shown, last_topic, last_timeframe, funnel_anchor_date, chat_draw_session_id, chat_messages_since_last_card",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (rowErr) {
    console.error("[chat/sync] users read", rowErr);
    return NextResponse.json(
      { error: "Failed to load profile" },
      { status: 500 },
    );
  }

  const emptySync = (): ChatSyncPayload => ({
    cardsShown: 0,
    lastTopic: null,
    lastTimeframe: null,
    plan: "free",
    visitDayOffset: 0,
    funnelAnchorDate: null,
    historyLen: 0,
    assistantCount: 0,
    userMessagesSinceLastCard: 0,
    chatDrawSessionIdFromDb: null,
  });

  if (!row) {
    return NextResponse.json({ chatSync: emptySync() });
  }

  const plan = row.plan ?? "free";
  const funnelAnchor = row.funnel_anchor_date as string | null;
  const todayUtc = utcDateString(new Date());
  const visitDayOffset = funnelAnchor
    ? Math.max(0, utcCalendarDaysBetween(funnelAnchor, todayUtc))
    : 0;

  const { count: historyLen } = await supabase
    .from("messages")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  const { count: assistantCount } = await supabase
    .from("messages")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("role", "assistant");

  const r = row as {
    chat_draw_session_id?: string | null;
    chat_messages_since_last_card?: number | null;
  };
  const chatSync: ChatSyncPayload = {
    cardsShown: row.cards_shown ?? 0,
    lastTopic: row.last_topic ?? null,
    lastTimeframe: row.last_timeframe ?? null,
    plan,
    visitDayOffset,
    funnelAnchorDate: funnelAnchor,
    historyLen: historyLen ?? 0,
    assistantCount: assistantCount ?? 0,
    userMessagesSinceLastCard: r.chat_messages_since_last_card ?? 0,
    chatDrawSessionIdFromDb: r.chat_draw_session_id ?? null,
  };

  return NextResponse.json({ chatSync });
}
