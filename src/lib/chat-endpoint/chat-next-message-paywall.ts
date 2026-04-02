import {
  FREE_CHAT_ASSISTANT_LIMIT_ANCHOR_DAY,
  FREE_CHAT_ASSISTANT_LIMIT_VISIT_DAY_1_2,
} from "@/lib/chat-endpoint/free-chat-limits";
import { getChatEndpointSupabaseAdmin } from "@/lib/chat-endpoint/supabase-admin";

function utcDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Messaggi assistente nel giorno UTC `utcDayYmd`, opzionalmente solo dopo `sinceIso` (post-login).
 * Stessa logica di POST /api/chat.
 */
export async function countAssistantMessagesOnUtcDaySince(
  supabaseAdmin: ReturnType<typeof getChatEndpointSupabaseAdmin>,
  userId: string,
  utcDayYmd: string,
  sinceIso: string | null,
): Promise<number> {
  const start = `${utcDayYmd}T00:00:00.000Z`;
  const endMs = Date.parse(`${utcDayYmd}T00:00:00.000Z`) + 24 * 60 * 60 * 1000;
  const end = new Date(endMs).toISOString();
  const lowerBound =
    sinceIso != null && sinceIso > start ? sinceIso : start;
  const { count, error } = await supabaseAdmin
    .from("messages")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "assistant")
    .gte("created_at", lowerBound)
    .lt("created_at", end);
  if (error) {
    console.error("[chat-next-message-paywall] count assistant day since:", error);
    return 0;
  }
  return count ?? 0;
}

export type FreePaywallNextParams = {
  plan: string;
  funnelAnchorDate: string | null;
  visitDayOffset: number;
  cardsShown: number;
  funnelD1CardCount: number;
  freeQuotaSinceIso: string | null;
};

/**
 * Dopo l’ultimo messaggio assistente salvato: il **prossimo** POST /api/chat dell’utente
 * andrà in PAYWALL? Allineato ai gate in `route.ts` (3 carte, visita ≥4, 10 assistenti/giorno UTC).
 */
export async function computeNextMessagePaywallLocked(
  supabase: ReturnType<typeof getChatEndpointSupabaseAdmin>,
  userId: string,
  p: FreePaywallNextParams,
): Promise<boolean> {
  if (p.plan !== "free") return false;
  if (p.cardsShown >= 3 || p.funnelD1CardCount >= 3) return true;
  if (!p.funnelAnchorDate) return false;
  if (p.visitDayOffset >= 3) return true;

  const todayUtc = utcDateString(new Date());

  if (p.visitDayOffset === 0) {
    const c = await countAssistantMessagesOnUtcDaySince(
      supabase,
      userId,
      p.funnelAnchorDate,
      p.freeQuotaSinceIso,
    );
    return c >= FREE_CHAT_ASSISTANT_LIMIT_ANCHOR_DAY;
  }
  if (p.visitDayOffset === 1 || p.visitDayOffset === 2) {
    const c = await countAssistantMessagesOnUtcDaySince(
      supabase,
      userId,
      todayUtc,
      p.freeQuotaSinceIso,
    );
    return c >= FREE_CHAT_ASSISTANT_LIMIT_VISIT_DAY_1_2;
  }
  return false;
}
