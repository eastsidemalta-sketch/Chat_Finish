/** Pure helpers for /ad2min3k analytics (no Supabase import). */

export type DatePreset =
  | "today"
  | "yesterday"
  | "last7"
  | "currentMonth"
  | "last30"
  | "lastMonth"
  | "currentYear"
  | "lastYear";

export type AnalyticsRow = {
  user_id: string | null;
  event_name: string | null;
  value: number | null;
  source: string | null;
  created_at: string;
};

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

function startOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 0, 1, 0, 0, 0, 0);
}

function endOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 11, 31, 23, 59, 59, 999);
}

export function getDateRangeBounds(
  preset: DatePreset,
  now = new Date(),
): { current: { start: Date; end: Date }; previous: { start: Date; end: Date } } {
  const today = startOfDay(now);

  switch (preset) {
    case "today": {
      const y = addDays(today, -1);
      return {
        current: { start: today, end: now },
        previous: { start: y, end: endOfDay(y) },
      };
    }
    case "yesterday": {
      const y = addDays(today, -1);
      const b = addDays(today, -2);
      return {
        current: { start: y, end: endOfDay(y) },
        previous: { start: b, end: endOfDay(b) },
      };
    }
    case "last7": {
      const curStart = startOfDay(addDays(today, -6));
      const prevStart = startOfDay(addDays(today, -13));
      const prevEnd = endOfDay(addDays(today, -7));
      return {
        current: { start: curStart, end: now },
        previous: { start: prevStart, end: prevEnd },
      };
    }
    case "last30": {
      const curStart = startOfDay(addDays(today, -29));
      const prevStart = startOfDay(addDays(today, -59));
      const prevEnd = endOfDay(addDays(today, -30));
      return {
        current: { start: curStart, end: now },
        previous: { start: prevStart, end: prevEnd },
      };
    }
    case "currentMonth": {
      const curStart = startOfMonth(now);
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return {
        current: { start: curStart, end: now },
        previous: {
          start: startOfMonth(lastMonth),
          end: endOfMonth(lastMonth),
        },
      };
    }
    case "lastMonth": {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const before = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      return {
        current: {
          start: startOfMonth(lastMonth),
          end: endOfMonth(lastMonth),
        },
        previous: {
          start: startOfMonth(before),
          end: endOfMonth(before),
        },
      };
    }
    case "currentYear": {
      const curStart = startOfYear(now);
      const lastY = now.getFullYear() - 1;
      return {
        current: { start: curStart, end: now },
        previous: {
          start: new Date(lastY, 0, 1, 0, 0, 0, 0),
          end: new Date(lastY, 11, 31, 23, 59, 59, 999),
        },
      };
    }
    case "lastYear": {
      const y = now.getFullYear() - 1;
      const y2 = now.getFullYear() - 2;
      return {
        current: {
          start: new Date(y, 0, 1, 0, 0, 0, 0),
          end: new Date(y, 11, 31, 23, 59, 59, 999),
        },
        previous: {
          start: new Date(y2, 0, 1, 0, 0, 0, 0),
          end: new Date(y2, 11, 31, 23, 59, 59, 999),
        },
      };
    }
    default: {
      const curStart = startOfDay(addDays(today, -6));
      const prevStart = startOfDay(addDays(today, -13));
      const prevEnd = endOfDay(addDays(today, -7));
      return {
        current: { start: curStart, end: now },
        previous: { start: prevStart, end: prevEnd },
      };
    }
  }
}

export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

export function formatPct(p: number | null): string {
  if (p === null) return "—";
  const sign = p > 0 ? "+" : "";
  return `${sign}${p.toFixed(1)}%`;
}

export function planFromValue(value: number | null): "basic" | "premium" | "unknown" {
  if (value === null || Number.isNaN(value)) return "unknown";
  if (Math.abs(value - 24.9) < 0.02) return "premium";
  if (Math.abs(value - 14.9) < 0.02) return "basic";
  return "unknown";
}

export function sourceChannel(
  source: string | null,
): "google" | "meta" | "tiktok" | "other" {
  const s = (source ?? "").toLowerCase();
  if (
    s.includes("google") ||
    s === "gclid" ||
    s.includes("ads.google")
  ) {
    return "google";
  }
  if (
    s.includes("facebook") ||
    s.includes("meta") ||
    s.includes("fb") ||
    s.includes("instagram")
  ) {
    return "meta";
  }
  if (s.includes("tiktok") || s.includes("tt_")) {
    return "tiktok";
  }
  return "other";
}

export function filterEventsInRange(
  rows: AnalyticsRow[],
  start: Date,
  end: Date,
): AnalyticsRow[] {
  const t0 = start.getTime();
  const t1 = end.getTime();
  return rows.filter((r) => {
    const t = new Date(r.created_at).getTime();
    return t >= t0 && t <= t1;
  });
}

export function countByEvent(rows: AnalyticsRow[], name: string): number {
  return rows.filter((r) => r.event_name === name).length;
}

/** Funnel step totals for the selected period (same date filter as other metrics). */
export function funnelEventCounts(rows: AnalyticsRow[]): {
  signup: number;
  paywall_view: number;
  checkout_started: number;
  purchase: number;
} {
  return {
    signup: countByEvent(rows, "signup"),
    paywall_view: countByEvent(rows, "paywall_view"),
    checkout_started: countByEvent(rows, "checkout_started"),
    purchase: countByEvent(rows, "purchase"),
  };
}

export function sumRevenuePurchases(rows: AnalyticsRow[]): number {
  return rows
    .filter((r) => r.event_name === "purchase" && r.value != null)
    .reduce((s, r) => s + (r.value ?? 0), 0);
}

export function uniqueUsers(rows: AnalyticsRow[], event: string): Set<string> {
  const s = new Set<string>();
  for (const r of rows) {
    if (r.event_name === event && r.user_id) s.add(r.user_id);
  }
  return s;
}

/** Daily buckets for trend (current range only). */
export function bucketByDay(
  rows: AnalyticsRow[],
  eventName: string,
  start: Date,
  end: Date,
): { label: string; count: number }[] {
  const map = new Map<string, number>();
  const d0 = startOfDay(start);
  const d1 = startOfDay(end);
  for (let d = new Date(d0); d <= d1; d = addDays(d, 1)) {
    const key = d.toISOString().slice(0, 10);
    map.set(key, 0);
  }
  for (const r of rows) {
    if (r.event_name !== eventName) continue;
    const t = new Date(r.created_at).getTime();
    if (t < start.getTime() || t > end.getTime()) continue;
    const key = startOfDay(new Date(r.created_at)).toISOString().slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, count]) => ({ label, count }));
}

export function purchasePlanCounts(rows: AnalyticsRow[]): {
  basic: number;
  premium: number;
  unknown: number;
} {
  let basic = 0;
  let premium = 0;
  let unknown = 0;
  for (const r of rows) {
    if (r.event_name !== "purchase") continue;
    const p = planFromValue(r.value);
    if (p === "basic") basic++;
    else if (p === "premium") premium++;
    else unknown++;
  }
  return { basic, premium, unknown };
}

export type ChannelMetrics = {
  signups: number;
  purchases: number;
  revenue: number;
};

export function metricsByChannel(
  rows: AnalyticsRow[],
): Record<"google" | "meta" | "tiktok", ChannelMetrics> {
  const empty = (): ChannelMetrics => ({
    signups: 0,
    purchases: 0,
    revenue: 0,
  });
  const out: Record<"google" | "meta" | "tiktok", ChannelMetrics> = {
    google: empty(),
    meta: empty(),
    tiktok: empty(),
  };
  for (const r of rows) {
    const ch = sourceChannel(r.source);
    if (ch === "other") continue;
    if (r.event_name === "signup") {
      out[ch].signups++;
    }
    if (r.event_name === "purchase") {
      out[ch].purchases++;
      out[ch].revenue += r.value ?? 0;
    }
  }
  return out;
}

/** Approximate avg hours from first signup to first purchase per user (global rows). */
export function avgTimeSignupToPurchaseHours(rows: AnalyticsRow[]): number | null {
  const byUser = new Map<
    string,
    { signups: Date[]; purchases: Date[] }
  >();
  for (const r of rows) {
    if (!r.user_id) continue;
    const uid = r.user_id;
    if (!byUser.has(uid)) byUser.set(uid, { signups: [], purchases: [] });
    const u = byUser.get(uid)!;
    const t = new Date(r.created_at);
    if (r.event_name === "signup") u.signups.push(t);
    if (r.event_name === "purchase") u.purchases.push(t);
  }
  const deltas: number[] = [];
  for (const [, u] of byUser) {
    if (u.signups.length === 0 || u.purchases.length === 0) continue;
    const firstSignup = new Date(
      Math.min(...u.signups.map((d) => d.getTime())),
    );
    const firstPurchase = new Date(
      Math.min(...u.purchases.map((d) => d.getTime())),
    );
    if (firstPurchase >= firstSignup) {
      deltas.push((firstPurchase.getTime() - firstSignup.getTime()) / 3600000);
    }
  }
  if (deltas.length === 0) return null;
  return deltas.reduce((a, b) => a + b, 0) / deltas.length;
}

export const PRESET_LABELS: Record<DatePreset, string> = {
  today: "Oggi",
  yesterday: "Ieri",
  last7: "Ultimi 7 giorni",
  currentMonth: "Mese corrente",
  last30: "Ultimi 30 giorni",
  lastMonth: "Mese scorso",
  currentYear: "Anno corrente",
  lastYear: "Anno scorso",
};
