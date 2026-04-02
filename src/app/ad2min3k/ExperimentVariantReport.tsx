"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { supabase } from "@/lib/supabase/client";

import { DataTable, SectionCard } from "./dashboard-components";

export type ExperimentReportApiRow = {
  country_id: string;
  source_id: string;
  variant_type: string;
  cohort_users: number;
  paywall_users: number;
  purchase_users: number;
  purchase_rate_pct: number | null;
  paywall_to_purchase_pct: number | null;
};

type ExperimentReportPayload = {
  from: string;
  to: string;
  globalUserCount: number;
  explorationUserCap: number;
  report: ExperimentReportApiRow[];
  labels: {
    countries: Record<string, string>;
    sources: Record<string, string>;
  };
  segmentDefaults: {
    country_id: string;
    source_id: string;
    default_variant_type: string;
    updated_at?: string;
  }[];
};

type Props = {
  fromIso: string;
  toIso: string;
};

export function ExperimentVariantReport({ fromIso, toIso }: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ExperimentReportPayload | null>(null);
  const [recomputeMsg, setRecomputeMsg] = useState<string | null>(null);
  const [recomputing, setRecomputing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Non autenticato.");
      }
      const params = new URLSearchParams();
      params.set("from", fromIso);
      params.set("to", toIso);
      const res = await fetch(`/api/admin/experiment-report?${params}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = (await res.json()) as ExperimentReportPayload & { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? `Errore ${res.status}`);
      }
      setPayload(json as ExperimentReportPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore caricamento report");
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [fromIso, toIso]);

  useEffect(() => {
    void load();
  }, [load]);

  const byCountry = useMemo(() => {
    const report = payload?.report ?? [];
    const map = new Map<string, ExperimentReportApiRow[]>();
    for (const r of report) {
      const arr = map.get(r.country_id) ?? [];
      arr.push(r);
      map.set(r.country_id, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [payload?.report]);

  const recomputeDefaults = useCallback(async () => {
    setRecomputing(true);
    setRecomputeMsg(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Non autenticato.");
      }
      const res = await fetch("/api/admin/experiment-segment-defaults", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromIso,
          to: toIso,
          minCohort: 5,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        updated?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? `Errore ${res.status}`);
      }
      setRecomputeMsg(
        `Aggiornati ${json.updated ?? 0} segmenti con default variant vincente per il periodo selezionato.`,
      );
      await load();
    } catch (e) {
      setRecomputeMsg(
        e instanceof Error ? e.message : "Ricalcolo fallito",
      );
    } finally {
      setRecomputing(false);
    }
  }, [fromIso, toIso, load]);

  if (loading) {
    return (
      <SectionCard title="O. Esperimenti — variant × source × country">
        <p className="text-sm text-gray-500">Caricamento report esperimenti…</p>
      </SectionCard>
    );
  }

  if (error) {
    return (
      <SectionCard title="O. Esperimenti — variant × source × country">
        <p className="text-sm text-rose-600">{error}</p>
        <p className="mt-2 text-xs text-gray-500">
          Esegui lo script SQL su Supabase:{" "}
          <code className="rounded bg-gray-100 px-1">sql/experiment-segment-tables.sql</code>
        </p>
      </SectionCard>
    );
  }

  const labels = payload?.labels ?? { countries: {}, sources: {} };

  return (
    <SectionCard title="O. Esperimenti — variant × source × country">
      <div className="mb-4 space-y-2 text-sm text-gray-600">
        <p>
          Utenti globali registrati:{" "}
          <span className="font-semibold text-black">
            {payload?.globalUserCount ?? "—"}
          </span>
          . Fase esplorazione (random tra variant): fino a{" "}
          <span className="font-semibold text-black">
            {payload?.explorationUserCap ?? 2000}
          </span>{" "}
          utenti (override con{" "}
          <code className="rounded bg-gray-100 px-1">EXPERIMENT_EXPLORATION_USER_CAP</code>
          ). Poi: default da tabella segmenti o{" "}
          <code className="rounded bg-gray-100 px-1">balanced</code>.
        </p>
        <p className="text-xs text-gray-500">
          Paywall / purchase = utenti distinti nel periodo con evento corrispondente;
          cohort = utenti con stesso country × source × variant sul profilo.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void recomputeDefaults()}
          disabled={recomputing}
          className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-black shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
        >
          {recomputing ? "Ricalcolo…" : "Applica default variant vincenti (per segmento)"}
        </button>
        {recomputeMsg ? (
          <span className="text-sm text-gray-700">{recomputeMsg}</span>
        ) : null}
      </div>

      {payload?.segmentDefaults && payload.segmentDefaults.length > 0 ? (
        <div className="mb-6 rounded-lg border border-gray-100 bg-gray-50/80 p-3 text-sm">
          <p className="font-medium text-black">Default attivi (DB)</p>
          <ul className="mt-2 space-y-1 text-gray-700">
            {payload.segmentDefaults.map((s) => (
              <li key={`${s.country_id}-${s.source_id}`}>
                <code className="rounded bg-white px-1">{s.country_id}</code> /
                <code className="rounded bg-white px-1">{s.source_id}</code> →{" "}
                <span className="font-semibold">{s.default_variant_type}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {byCountry.length === 0 ? (
        <p className="text-sm text-gray-500">Nessun dato nel periodo.</p>
      ) : (
        <div className="space-y-8">
          {byCountry.map(([countryId, rows]) => {
            const countryLabel = labels.countries[countryId];
            const bySource = new Map<string, ExperimentReportApiRow[]>();
            for (const r of rows) {
              const arr = bySource.get(r.source_id) ?? [];
              arr.push(r);
              bySource.set(r.source_id, arr);
            }
            const sources = Array.from(bySource.entries()).sort(([a], [b]) =>
              a.localeCompare(b),
            );
            return (
              <div key={countryId}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Paese {countryId}
                  {countryLabel ? (
                    <span className="ml-2 font-normal normal-case text-gray-700">
                      ({countryLabel})
                    </span>
                  ) : null}
                </h3>
                <div className="space-y-4">
                  {sources.map(([sourceId, sourceRows]) => {
                    const sourceLabel = labels.sources[sourceId];
                    const tableRows = [...sourceRows].sort((a, b) =>
                      a.variant_type.localeCompare(b.variant_type),
                    );
                    return (
                      <div
                        key={`${countryId}-${sourceId}`}
                        className="rounded-lg border border-gray-100 p-3"
                      >
                        <p className="mb-2 text-sm font-medium text-black">
                          Source{" "}
                          <code className="rounded bg-gray-100 px-1">{sourceId}</code>
                          {sourceLabel ? (
                            <span className="ml-2 text-gray-600">
                              ({sourceLabel})
                            </span>
                          ) : null}
                        </p>
                        <DataTable
                          columns={[
                            "variant_type",
                            "cohort",
                            "paywall (utenti)",
                            "purchase (utenti)",
                            "CR purchase %",
                            "purchase / paywall %",
                          ]}
                          rows={tableRows.map((r) => [
                            r.variant_type,
                            r.cohort_users,
                            r.paywall_users,
                            r.purchase_users,
                            r.purchase_rate_pct === null
                              ? "—"
                              : `${r.purchase_rate_pct.toFixed(1)}%`,
                            r.paywall_to_purchase_pct === null
                              ? "—"
                              : `${r.paywall_to_purchase_pct.toFixed(1)}%`,
                          ])}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-xs text-gray-500">
        Etichette per paese/source: tabella{" "}
        <code className="rounded bg-gray-100 px-1">experiment_country_labels</code> /{" "}
        <code className="rounded bg-gray-100 px-1">experiment_source_labels</code> o API{" "}
        <code className="rounded bg-gray-100 px-1">PATCH /api/admin/experiment-labels</code>
        .
      </p>
    </SectionCard>
  );
}
