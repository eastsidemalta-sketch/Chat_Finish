import { NextResponse } from "next/server";

import {
  requireAdmin,
  getServiceRoleSupabase,
} from "@/lib/admin-auth-request";
import {
  buildExperimentReport,
  type ExperimentEventRow,
  type ExperimentUserRow,
} from "@/lib/experiments/aggregateExperimentReport";
import { getExplorationUserCap } from "@/lib/experiments/resolveInitialVariant";

export const runtime = "nodejs";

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
 * GET /api/admin/experiment-report?from=ISO&to=ISO
 * Report conversioni per variant × source × country (paywall/purchase da analytics_events).
 */
export async function GET(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const now = new Date();
  const defaultFrom = new Date(now);
  defaultFrom.setDate(defaultFrom.getDate() - 89);
  defaultFrom.setHours(0, 0, 0, 0);

  const fromStr = url.searchParams.get("from");
  const toStr = url.searchParams.get("to");
  const from = fromStr ? new Date(fromStr) : defaultFrom;
  const to = toStr ? new Date(toStr) : now;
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

    const { count: globalUserCount } = await supabase
      .from("users")
      .select("*", { count: "exact", head: true });

    const countryLabelsRes = await supabase
      .from("experiment_country_labels")
      .select("country_id, label");
    const sourceLabelsRes = await supabase
      .from("experiment_source_labels")
      .select("source_id, label");
    const segmentDefaultsRes = await supabase
      .from("experiment_segment_defaults")
      .select("country_id, source_id, default_variant_type, updated_at");

    const countryLabels = countryLabelsRes.error ? [] : countryLabelsRes.data;
    const sourceLabels = sourceLabelsRes.error ? [] : sourceLabelsRes.data;
    const segmentDefaults = segmentDefaultsRes.error ? [] : segmentDefaultsRes.data;

    const report = buildExperimentReport(users, events);

    const countryLabelMap = Object.fromEntries(
      (countryLabels ?? []).map((r: { country_id: string; label: string }) => [
        r.country_id,
        r.label,
      ]),
    );
    const sourceLabelMap = Object.fromEntries(
      (sourceLabels ?? []).map((r: { source_id: string; label: string }) => [
        r.source_id,
        r.label,
      ]),
    );

    return NextResponse.json({
      from: from.toISOString(),
      to: to.toISOString(),
      globalUserCount: globalUserCount ?? 0,
      explorationUserCap: getExplorationUserCap(),
      report,
      labels: {
        countries: countryLabelMap,
        sources: sourceLabelMap,
      },
      segmentDefaults: segmentDefaults ?? [],
    });
  } catch (e) {
    console.error("[experiment-report]", e);
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Failed to build experiment report",
      },
      { status: 500 },
    );
  }
}
