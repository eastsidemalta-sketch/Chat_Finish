import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

type PurchaseEventRow = {
  value?: number;
  properties?: any;
};

function sumAmountFromProperties(rows: PurchaseEventRow[] | null): number {
  if (!rows?.length) return 0;
  let total = 0;
  for (const row of rows) {
    total += amountFromProperties(row.properties);
  }
  return total;
}

function amountFromProperties(properties: Record<string, unknown> | null): number {
  if (properties === null || properties === undefined) return 0;
  const raw = properties.amount;
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (typeof raw === "string") {
    const n = Number.parseFloat(raw.trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/**
 * Lifetime value for a user: sum of `properties.value` on all `purchase` events.
 */
export async function getUserLTV(userId: string): Promise<number> {
  const id = userId?.trim();
  if (!id) return 0;
  if (!supabase) return 0;

  const { data, error } = await supabase
    .from("analytics_events")
    .select("value")
    .eq("user_id", id)
    .eq("event_name", "purchase");

 

  if (error) return 0;

  const rows =
    (data as (PurchaseEventRow & { value?: unknown })[] | null) ?? [];
  let total = 0;
  for (const event of rows) {
    const amount = Number(event?.value) || 0;
    total += amount;
  }
  return total;
}

export async function getAverageLTV(): Promise<number> {
  const { data, error } = await supabase
    .from("analytics_events")
    .select("user_id, value")
    .eq("event_name", "purchase");

  if (error) return 0;

  const rows = (data as { user_id: string | null; value?: unknown }[] | null) ?? null;
  if (!rows?.length) return 0;

  const byUser = new Map<string, number>();
  for (const row of rows) {
    if (row.user_id === null || row.user_id === undefined) continue;
    const uid = String(row.user_id).trim();
    if (!uid) continue;

    const raw = row.value;
    const n = Number(raw);
    const amt = Number.isFinite(n) ? n : 0;

    byUser.set(uid, (byUser.get(uid) ?? 0) + amt);
  }

  if (byUser.size === 0) return 0;

  let sum = 0;
  for (const v of byUser.values()) {
    sum += v;
  }
  return sum / byUser.size;
}

export async function getLTVBySource(): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("analytics_events")
    .select("source, value")
    .eq("event_name", "purchase");

  if (error) return {};

  const rows = (data as { source: string | null; value?: unknown }[] | null) ?? null;
  if (!rows?.length) return {};

  const out: Record<string, number> = {};
  for (const row of rows) {
    const rawSrc = row.source;
    const key =
      rawSrc === null || rawSrc === undefined || String(rawSrc).trim() === ""
        ? "unknown"
        : String(rawSrc).trim();

    const n = Number(row.value);
    const amt = Number.isFinite(n) ? n : 0;

    out[key] = (out[key] ?? 0) + amt;
  }

  return out;
}

export async function getTopLTVUsers(
  limit: number = 10,
): Promise<Array<{ user_id: string; ltv: number }>> {
  const { data, error } = await supabase
    .from("analytics_events")
    .select("user_id, value")
    .eq("event_name", "purchase");

  if (error) return [];

  const rows = (data as { user_id: string | null; value?: unknown }[] | null) ?? null;
  if (!rows?.length) return [];

  const byUser = new Map<string, number>();
  for (const row of rows) {
    if (row.user_id === null || row.user_id === undefined) continue;
    const uid = String(row.user_id).trim();
    if (!uid) continue;

    const n = Number(row.value);
    const amt = Number.isFinite(n) ? n : 0;

    byUser.set(uid, (byUser.get(uid) ?? 0) + amt);
  }

  const cap = Math.max(0, Math.floor(limit));
  const sorted = Array.from(byUser.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, cap);

  return sorted.map(([user_id, ltv]) => ({ user_id, ltv }));
}

export async function getRevenueTimeseries(): Promise<
  Array<{ date: string; revenue: number }>
> {
  const { data, error } = await supabase
    .from("analytics_events")
    .select("created_at, value")
    .eq("event_name", "purchase");

  if (error) return [];

  const rows =
    (data as { created_at: string | null; value?: unknown }[] | null) ?? null;
  if (!rows?.length) return [];

  const byDay = new Map<string, number>();
  for (const row of rows) {
    if (row.created_at === null || row.created_at === undefined) continue;
    const d = new Date(row.created_at);
    if (Number.isNaN(d.getTime())) continue;
    const key = d.toISOString().slice(0, 10);

    const n = Number(row.value);
    const amt = Number.isFinite(n) ? n : 0;

    byDay.set(key, (byDay.get(key) ?? 0) + amt);
  }

  return Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, revenue]) => ({ date, revenue }));
}

export async function getConversionBySource(): Promise<
  Record<string, { signup: number; purchase: number; conversion: number }>
> {
  const { data, error } = await supabase
    .from("analytics_events")
    .select("source, event_name")
    .in("event_name", ["signup", "purchase"]);

  if (error) return {};

  const rows =
    (data as { source: string | null; event_name: string | null }[] | null) ??
    null;
  if (!rows?.length) return {};

  const buckets: Record<string, { signup: number; purchase: number }> = {};

  for (const row of rows) {
    const rawSrc = row.source;
    const key =
      rawSrc === null || rawSrc === undefined || String(rawSrc).trim() === ""
        ? "unknown"
        : String(rawSrc).trim();

    if (!buckets[key]) buckets[key] = { signup: 0, purchase: 0 };

    if (row.event_name === "signup") buckets[key].signup++;
    else if (row.event_name === "purchase") buckets[key].purchase++;
  }

  const out: Record<
    string,
    { signup: number; purchase: number; conversion: number }
  > = {};

  for (const [k, v] of Object.entries(buckets)) {
    const conversion = v.signup === 0 ? 0 : v.purchase / v.signup;
    out[k] = { ...v, conversion };
  }

  return out;
}
