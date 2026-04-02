import { NextResponse } from "next/server";

import {
  requireAdmin,
  getServiceRoleSupabase,
} from "@/lib/admin-auth-request";

export const runtime = "nodejs";

type Body = {
  countries?: { country_id: string; label: string }[];
  sources?: { source_id: string; label: string }[];
};

/**
 * GET — elenco etichette.
 * PATCH — upsert batch (body: { countries: [{ country_id, label }], sources: [...] }).
 */
export async function GET(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  try {
    const supabase = getServiceRoleSupabase();
    const [{ data: countries }, { data: sources }] = await Promise.all([
      supabase.from("experiment_country_labels").select("country_id, label"),
      supabase.from("experiment_source_labels").select("source_id, label"),
    ]);
    return NextResponse.json({
      countries: countries ?? [],
      sources: sources ?? [],
    });
  } catch (e) {
    console.error("[experiment-labels GET]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const countryRows = (body.countries ?? [])
    .map((r) => ({
      country_id: r.country_id?.trim() ?? "",
      label: r.label?.trim() ?? "",
    }))
    .filter((r) => r.country_id && r.label);

  const sourceRows = (body.sources ?? [])
    .map((r) => ({
      source_id: r.source_id?.trim() ?? "",
      label: r.label?.trim() ?? "",
    }))
    .filter((r) => r.source_id && r.label);

  try {
    const supabase = getServiceRoleSupabase();
    if (countryRows.length > 0) {
      const { error } = await supabase
        .from("experiment_country_labels")
        .upsert(countryRows, { onConflict: "country_id" });
      if (error) throw error;
    }
    if (sourceRows.length > 0) {
      const { error } = await supabase
        .from("experiment_source_labels")
        .upsert(sourceRows, { onConflict: "source_id" });
      if (error) throw error;
    }
    return NextResponse.json({ ok: true, countries: countryRows.length, sources: sourceRows.length });
  } catch (e) {
    console.error("[experiment-labels PATCH]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed" },
      { status: 500 },
    );
  }
}
