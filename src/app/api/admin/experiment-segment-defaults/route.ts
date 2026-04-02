import { NextResponse } from "next/server";

import {
  requireAdmin,
  getServiceRoleSupabase,
} from "@/lib/admin-auth-request";
import {
  buildExperimentReport,
  computeSegmentWinners,
  type ExperimentEventRow,
  type ExperimentUserRow,
} from "@/lib/experiments/aggregateExperimentReport";

export const runtime = "nodejs";

const DEFAULT_MIN_COHORT = 5;

async function fetchPaged<T>(
  run: (from: number, to: number) => Promise<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const pageSize = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const to = from + pageSize - 1;
    const { data, error } = await run(from, to);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    out.push(...data);
    if (data.length < pageSize) break;
  }
  return out;
}

/**
 * POST /api/admin/experiment-segment-defaults
 * Body JSON opzionale: { "from": ISO, "to": ISO, "minCohort": number }
 * Ricalcola i default per segmento (miglior purchase rate) e upsert su experiment_segment_defaults.
 */
export async function POST(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  let body: {
    from?: string;
    to?: string;
    minCohort?: number;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const now = new Date();
  const defaultFrom = new Date(now);
  defaultFrom.setDate(defaultFrom.getDate() - 364);
  defaultFrom.setHours(0, 0, 0, 0);

  const from = body.from ? new Date(body.from) : defaultFrom;
  const to = body.to ? new Date(body.to) : now;
  const minCohort =
    typeof body.minCohort === "number" && body.minCohort >= 1
      ? Math.floor(body.minCohort)
      : DEFAULT_MIN_COHORT;

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return NextResponse.json(
      { error: "Invalid from/to (use ISO 8601)" },
      { status: 400 },
    );
  }

  try {
    const supabase = getServiceRoleSupabase();

    const users = await fetchPaged<ExperimentUserRow>(async (fromI, toI) =>
      supabase
        .from("users")
        .select("id, variant_type, source_id, country_id")
        .range(fromI, toI),
    );

    const events = await fetchPaged<ExperimentEventRow>(async (fromI, toI) =>
      supabase
        .from("analytics_events")
        .select("user_id, event_name")
        .in("event_name", ["paywall_view", "purchase"])
        .gte("created_at", from.toISOString())
        .lte("created_at", to.toISOString())
        .range(fromI, toI),
    );

    const report = buildExperimentReport(users, events);
    const winners = computeSegmentWinners(report, minCohort);

    const upserts = winners.map((w) => ({
      country_id: w.country_id,
      source_id: w.source_id,
      default_variant_type: w.default_variant_type,
      updated_at: new Date().toISOString(),
    }));

    if (upserts.length > 0) {
      const { error: upErr } = await supabase
        .from("experiment_segment_defaults")
        .upsert(upserts, { onConflict: "country_id,source_id" });
      if (upErr) throw upErr;
    }

    return NextResponse.json({
      ok: true,
      from: from.toISOString(),
      to: to.toISOString(),
      minCohort,
      updated: upserts.length,
      winners,
    });
  } catch (e) {
    console.error("[experiment-segment-defaults]", e);
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "Failed to recompute segment defaults",
      },
      { status: 500 },
    );
  }
}
