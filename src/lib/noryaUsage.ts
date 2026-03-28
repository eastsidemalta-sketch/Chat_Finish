/**
 * Behavior-based usage for engagement upsell (client-only).
 * localStorage key: norya_usage — { days_active, messages_count, last_seen }
 */

export const NORYA_USAGE_KEY = "norya_usage";
export const NORYA_UPSELL_SHOWN_KEY = "norya_upsell_shown";

export type NoryaUsage = {
  days_active: number;
  messages_count: number;
  last_seen: string;
};

function sameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function parseUsage(raw: string | null): NoryaUsage | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<NoryaUsage>;
    if (
      typeof p.days_active !== "number" ||
      typeof p.messages_count !== "number" ||
      typeof p.last_seen !== "string"
    ) {
      return null;
    }
    return {
      days_active: p.days_active,
      messages_count: p.messages_count,
      last_seen: p.last_seen,
    };
  } catch {
    return null;
  }
}

/**
 * Call after each user message. Updates norya_usage; returns true once when the soft upsell should
 * be shown (engagement threshold), not again after norya_upsell_shown is set.
 */
export function recordUserMessageAndMaybeTriggerBehaviorUpsell(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const now = new Date();
    const nowIso = now.toISOString();
    const existing = parseUsage(localStorage.getItem(NORYA_USAGE_KEY));

    let usage: NoryaUsage;
    if (!existing) {
      usage = { days_active: 1, messages_count: 1, last_seen: nowIso };
    } else {
      const lastDate = new Date(existing.last_seen);
      const sameDay = sameCalendarDay(lastDate, now);
      const nextMessages = existing.messages_count + 1;
      if (sameDay) {
        usage = {
          ...existing,
          messages_count: nextMessages,
          last_seen: nowIso,
        };
      } else {
        usage = {
          days_active: existing.days_active + 1,
          messages_count: nextMessages,
          last_seen: nowIso,
        };
      }
    }

    localStorage.setItem(NORYA_USAGE_KEY, JSON.stringify(usage));

    if (localStorage.getItem(NORYA_UPSELL_SHOWN_KEY) === "true") return false;
    if (localStorage.getItem("norya_plan")) return false;

    if (usage.days_active >= 3 && usage.messages_count >= 20) {
      localStorage.setItem(NORYA_UPSELL_SHOWN_KEY, "true");
      return true;
    }
    return false;
  } catch {
    /* private mode */
    return false;
  }
}
