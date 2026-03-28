"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  avgTimeSignupToPurchaseHours,
  bucketByDay,
  countByEvent,
  filterEventsInRange,
  funnelEventCounts,
  getDateRangeBounds,
  metricsByChannel,
  pctChange,
  purchasePlanCounts,
  sumRevenuePurchases,
  type AnalyticsRow,
  type DatePreset,
  uniqueUsers,
} from "@/lib/analytics-dashboard";
import { supabase } from "@/lib/supabase/client";

import {
  ComparisonPill,
  DataTable,
  DatePresetSelect,
  FunnelSteps,
  KpiCard,
  SectionCard,
  SimpleBarChart,
  SimpleLineChart,
} from "./dashboard-components";
import { LtvDashboard } from "@/components/admin/LtvDashboard";
import { LtvCharts } from "@/components/admin/LtvCharts";

const ADMIN_EMAILS = ["eastside.malta@gmail.com"];

function stripeYearOptions(): number[] {
  const y = new Date().getFullYear();
  return [y, y - 1, y - 2, y - 3, y - 4];
}

function comparisonPeriodLabel(preset: DatePreset): string {
  const map: Record<DatePreset, string> = {
    today: "ieri",
    yesterday: "l'altro ieri",
    last7: "7 giorni precedenti",
    last30: "30 giorni precedenti",
    currentMonth: "mese precedente",
    lastMonth: "mese prima",
    currentYear: "anno precedente",
    lastYear: "anno prima",
  };
  return map[preset];
}

export default function Ad2min3kDashboardPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [preset, setPreset] = useState<DatePreset>("last7");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<AnalyticsRow[]>([]);
  const [rowsTtp, setRowsTtp] = useState<AnalyticsRow[]>([]);
  const [stripeReportRows, setStripeReportRows] = useState<
    { country: string; revenue: number; orders: number }[]
  >([]);
  const [stripeReportLoading, setStripeReportLoading] = useState(false);
  const [stripeReportError, setStripeReportError] = useState<string | null>(
    null,
  );
  const [stripeReportYear, setStripeReportYear] = useState(() =>
    new Date().getFullYear(),
  );
  const [stripeReportMonth, setStripeReportMonth] = useState<number | "all">(
    () => new Date().getMonth() + 1,
  );
  const [stripeReportCountry, setStripeReportCountry] = useState("");

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email?.trim().toLowerCase() ?? "";
      const admins = ADMIN_EMAILS.map((e) => e.trim().toLowerCase());
      if (!email || !admins.includes(email)) {
        router.replace("/");
        return;
      }
      setAllowed(true);
    })();
  }, [router]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const bounds = getDateRangeBounds(preset);
      const overallStart = new Date(
        Math.min(bounds.previous.start.getTime(), bounds.current.start.getTime()),
      );
      const overallEnd = new Date(
        Math.max(bounds.previous.end.getTime(), bounds.current.end.getTime()),
      );

      const { data, error: qErr } = await supabase
        .from("analytics_events")
        .select("user_id, event_name, value, source, created_at")
        .gte("created_at", overallStart.toISOString())
        .lte("created_at", overallEnd.toISOString())
        .order("created_at", { ascending: true })
        .limit(10000);

      if (qErr) throw qErr;
      setRows((data ?? []) as AnalyticsRow[]);

      const ttpSince = new Date();
      ttpSince.setFullYear(ttpSince.getFullYear() - 1);
      const { data: ttpData, error: ttpErr } = await supabase
        .from("analytics_events")
        .select("user_id, event_name, value, source, created_at")
        .in("event_name", ["signup", "purchase"])
        .gte("created_at", ttpSince.toISOString())
        .order("created_at", { ascending: true })
        .limit(10000);

      if (ttpErr) throw ttpErr;
      setRowsTtp((ttpData ?? []) as AnalyticsRow[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore caricamento dati");
      setRows([]);
      setRowsTtp([]);
    } finally {
      setLoading(false);
    }
  }, [preset]);

  useEffect(() => {
    if (!allowed) return;
    void loadData();
  }, [allowed, loadData]);

  const loadStripeReport = useCallback(async () => {
    if (!allowed) return;
    setStripeReportLoading(true);
    setStripeReportError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Non autenticato: effettua il login.");
      }
      const params = new URLSearchParams();
      params.set("year", String(stripeReportYear));
      if (stripeReportMonth !== "all") {
        params.set("month", String(stripeReportMonth));
      }
      const cc = stripeReportCountry.trim().toUpperCase();
      if (cc) {
        params.set("country", cc);
      }
      const res = await fetch(`/api/stripe-report?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const json = (await res.json()) as {
        data?: { country: string; revenue: number; orders: number }[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? "Stripe report failed");
      }
      setStripeReportRows(Array.isArray(json.data) ? json.data : []);
    } catch (e) {
      setStripeReportError(
        e instanceof Error ? e.message : "Errore report Stripe",
      );
      setStripeReportRows([]);
    } finally {
      setStripeReportLoading(false);
    }
  }, [allowed, stripeReportYear, stripeReportMonth, stripeReportCountry]);

  const downloadStripeExport = useCallback(
    async (format: "csv" | "detailed-csv") => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setStripeReportError("Non autenticato: effettua il login.");
        return;
      }
      const params = new URLSearchParams();
      params.set("format", format);
      params.set("year", String(stripeReportYear));
      if (stripeReportMonth !== "all") {
        params.set("month", String(stripeReportMonth));
      }
      const cc = stripeReportCountry.trim().toUpperCase();
      if (cc) {
        params.set("country", cc);
      }
      const res = await fetch(`/api/stripe-report?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setStripeReportError(j.error ?? `Export fallito (${res.status})`);
        return;
      }
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download =
        format === "csv"
          ? "stripe-fiscal-report.csv"
          : "stripe-fiscal-report-detailed.csv";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);
    },
    [stripeReportYear, stripeReportMonth, stripeReportCountry],
  );

  const downloadStripeJsonDetailed = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setStripeReportError("Non autenticato: effettua il login.");
      return;
    }
    const params = new URLSearchParams();
    params.set("format", "detailed");
    params.set("year", String(stripeReportYear));
    if (stripeReportMonth !== "all") {
      params.set("month", String(stripeReportMonth));
    }
    const cc = stripeReportCountry.trim().toUpperCase();
    if (cc) {
      params.set("country", cc);
    }
    const res = await fetch(`/api/stripe-report?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });
    const j = (await res.json().catch(() => ({}))) as {
      data?: unknown;
      error?: string;
    };
    if (!res.ok) {
      setStripeReportError(j.error ?? `Export fallito (${res.status})`);
      return;
    }
    const blob = new Blob([JSON.stringify(j.data ?? [], null, 2)], {
      type: "application/json",
    });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = "stripe-fiscal-report-detailed.json";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  }, [stripeReportYear, stripeReportMonth, stripeReportCountry]);

  useEffect(() => {
    void loadStripeReport();
  }, [loadStripeReport]);

  const bounds = useMemo(() => getDateRangeBounds(preset), [preset]);

  const currentRows = useMemo(
    () =>
      filterEventsInRange(
        rows,
        bounds.current.start,
        bounds.current.end,
      ),
    [rows, bounds],
  );

  const previousRows = useMemo(
    () =>
      filterEventsInRange(
        rows,
        bounds.previous.start,
        bounds.previous.end,
      ),
    [rows, bounds],
  );

  const cmpLabel = comparisonPeriodLabel(preset);

  const signupsCur = useMemo(
    () => countByEvent(currentRows, "signup"),
    [currentRows],
  );
  const signupsPrev = useMemo(
    () => countByEvent(previousRows, "signup"),
    [previousRows],
  );

  const purchasesCur = useMemo(
    () => countByEvent(currentRows, "purchase"),
    [currentRows],
  );
  const purchasesPrev = useMemo(
    () => countByEvent(previousRows, "purchase"),
    [previousRows],
  );

  const revenueCur = useMemo(
    () => sumRevenuePurchases(currentRows),
    [currentRows],
  );
  const revenuePrev = useMemo(
    () => sumRevenuePurchases(previousRows),
    [previousRows],
  );

  const plansCur = useMemo(
    () => purchasePlanCounts(currentRows),
    [currentRows],
  );
  const plansPrev = useMemo(
    () => purchasePlanCounts(previousRows),
    [previousRows],
  );

  const uniqueSignupsCur = useMemo(
    () => uniqueUsers(currentRows, "signup").size,
    [currentRows],
  );

  const arpuCur =
    uniqueSignupsCur > 0 ? revenueCur / uniqueSignupsCur : null;
  const uniqueSignupsPrev = useMemo(
    () => uniqueUsers(previousRows, "signup").size,
    [previousRows],
  );
  const arpuPrev =
    uniqueSignupsPrev > 0
      ? sumRevenuePurchases(previousRows) / uniqueSignupsPrev
      : null;

  const conversionCur =
    uniqueSignupsCur > 0 ? (purchasesCur / uniqueSignupsCur) * 100 : null;
  const conversionPrev =
    uniqueSignupsPrev > 0
      ? (purchasesPrev / uniqueSignupsPrev) * 100
      : null;

  const signupTrend = useMemo(
    () =>
      bucketByDay(
        currentRows,
        "signup",
        bounds.current.start,
        bounds.current.end,
      ),
    [currentRows, bounds],
  );

  const revenueTrend = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const r of currentRows) {
      if (r.event_name !== "purchase" || r.value == null) continue;
      const key = new Date(r.created_at).toISOString().slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + r.value);
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, count]) => ({
        label,
        count: Math.round(count * 100) / 100,
      }));
  }, [currentRows]);

  const channelCur = useMemo(
    () => metricsByChannel(currentRows),
    [currentRows],
  );

  const timeToPayH = useMemo(() => avgTimeSignupToPurchaseHours(rowsTtp), [rowsTtp]);

  const pctPlans =
    plansCur.basic + plansCur.premium > 0
      ? {
          basic:
            (plansCur.basic / (plansCur.basic + plansCur.premium)) * 100,
          premium:
            (plansCur.premium / (plansCur.basic + plansCur.premium)) * 100,
        }
      : null;

  const funnelCur = useMemo(
    () => funnelEventCounts(currentRows),
    [currentRows],
  );

  const funnelSteps = useMemo(
    () => [
      { label: "Signup", count: funnelCur.signup },
      { label: "Paywall", count: funnelCur.paywall_view },
      { label: "Checkout", count: funnelCur.checkout_started },
      { label: "Purchase", count: funnelCur.purchase },
    ],
    [funnelCur],
  );

  const topSubsRows = useMemo(() => {
    const byUser = new Map<string, { rev: number; first?: string }>();
    for (const r of currentRows) {
      if (r.event_name !== "purchase" || !r.user_id) continue;
      const u = byUser.get(r.user_id) ?? { rev: 0 };
      u.rev += r.value ?? 0;
      if (!u.first || r.created_at < u.first) u.first = r.created_at;
      byUser.set(r.user_id, u);
    }
    const list = Array.from(byUser.entries())
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 15);
    return list.map((x) => [
      x.id.slice(0, 8) + "…",
      x.first ? new Date(x.first).toLocaleDateString("it-IT") : "—",
      x.rev.toFixed(2) + " €",
    ]) as (string | number)[][];
  }, [currentRows]);

  if (!allowed) {
    return null;
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-black pb-16">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="space-y-4 border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Analytics Norya
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Periodo:{" "}
              {bounds.current.start.toLocaleString("it-IT", {
                dateStyle: "short",
              })}{" "}
              —{" "}
              {bounds.current.end.toLocaleString("it-IT", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </p>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium uppercase text-gray-500">
              Filtro data
            </p>
            <DatePresetSelect value={preset} onChange={setPreset} />
          </div>
          <p className="text-sm text-gray-500">
            Confronto con{" "}
            <span className="font-medium text-black">{cmpLabel}</span> (
            {bounds.previous.start.toLocaleDateString("it-IT")} —{" "}
            {bounds.previous.end.toLocaleDateString("it-IT")})
          </p>
        </header>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-gray-500">Caricamento…</p>
        ) : null}

        {!loading && !error ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <KpiCard
                title="Revenue"
                value={`${revenueCur.toFixed(2)} €`}
                comparison={
                  <ComparisonPill
                    label={cmpLabel}
                    pct={pctChange(revenueCur, revenuePrev)}
                  />
                }
              />
              <KpiCard
                title="Iscritti (signup)"
                value={String(signupsCur)}
                comparison={
                  <ComparisonPill
                    label={cmpLabel}
                    pct={pctChange(signupsCur, signupsPrev)}
                  />
                }
              />
              <KpiCard
                title="Conversione signup→purchase"
                value={
                  conversionCur === null ? "—" : `${conversionCur.toFixed(1)}%`
                }
                sub={`Acquisti: ${purchasesCur}`}
                comparison={
                  <ComparisonPill
                    label={cmpLabel}
                    pct={
                      conversionCur === null || conversionPrev === null
                        ? null
                        : pctChange(conversionCur, conversionPrev)
                    }
                  />
                }
              />
              <KpiCard
                title="ARPU (rev / utenti signup)"
                value={arpuCur === null ? "—" : `${arpuCur.toFixed(2)} €`}
                comparison={
                  <ComparisonPill
                    label={cmpLabel}
                    pct={
                      arpuCur === null || arpuPrev === null
                        ? null
                        : pctChange(arpuCur, arpuPrev)
                    }
                  />
                }
              />
              <KpiCard
                title="Acquisti"
                value={String(purchasesCur)}
                comparison={
                  <ComparisonPill
                    label={cmpLabel}
                    pct={pctChange(purchasesCur, purchasesPrev)}
                  />
                }
              />
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <SectionCard title="A. Iscritti — trend">
                <SimpleLineChart points={signupTrend} />
              </SectionCard>
              <SectionCard title="E. Revenue — trend (importi per giorno)">
                <SimpleLineChart points={revenueTrend} />
              </SectionCard>
            </div>

            <SectionCard title="B. Funnel">
              <div className="mb-4 space-y-1 text-sm text-gray-600">
                <p>signup → {funnelCur.signup}</p>
                <p>paywall → {funnelCur.paywall_view}</p>
                <p>checkout → {funnelCur.checkout_started}</p>
                <p>purchase → {funnelCur.purchase}</p>
              </div>
              <FunnelSteps steps={funnelSteps} />
            </SectionCard>

            <div className="grid gap-6 lg:grid-cols-2">
              <SectionCard title="C. Abbonamenti — conteggi piano">
                <SimpleBarChart
                  items={[
                    { label: "Piano 1 (basic)", value: plansCur.basic },
                    { label: "Piano 2 (premium)", value: plansCur.premium },
                  ]}
                />
                <p className="mt-3 text-xs text-gray-500">
                  Periodo precedente: basic {plansPrev.basic}, premium{" "}
                  {plansPrev.premium}
                </p>
              </SectionCard>
              <SectionCard title="D. Distribuzione piani (%)">
                {pctPlans ? (
                  <div className="space-y-2 text-sm">
                    <p>
                      Basic:{" "}
                      <span className="font-semibold">
                        {pctPlans.basic.toFixed(1)}%
                      </span>
                    </p>
                    <p>
                      Premium:{" "}
                      <span className="font-semibold">
                        {pctPlans.premium.toFixed(1)}%
                      </span>
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">Nessun acquisto nel periodo.</p>
                )}
              </SectionCard>
            </div>

            <SectionCard title="G. Analisi sorgente (signup / purchase / revenue)">
              <div className="grid gap-4 sm:grid-cols-3">
                {(["google", "meta", "tiktok"] as const).map((ch) => (
                  <div
                    key={ch}
                    className="rounded-lg border border-gray-100 p-3"
                  >
                    <p className="font-semibold capitalize text-black">{ch}</p>
                    <p className="mt-2 text-sm text-gray-600">
                      Signup: {channelCur[ch].signups}
                    </p>
                    <p className="text-sm text-gray-600">
                      Purchase: {channelCur[ch].purchases}
                    </p>
                    <p className="text-sm text-gray-600">
                      Revenue: {channelCur[ch].revenue.toFixed(2)} €
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Il campo <code className="rounded bg-gray-100 px-1">source</code>{" "}
                deriva da UTM; voci non mappate finiscono in &quot;altro&quot; (non
                mostrato qui).
              </p>
            </SectionCard>

            <SectionCard title="H. Upsell performance">
              <p className="text-sm text-gray-500">
                Checkout upsell e chat upsell non sono ancora persistiti in
                database. Aggiungi eventi (es.{" "}
                <code className="rounded bg-gray-100 px-1">
                  upsell_checkout_shown
                </code>
                ,{" "}
                <code className="rounded bg-gray-100 px-1">
                  upsell_chat_click
                </code>
                ) per popolare shown / clicked / CTR.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                  1. Upsell al checkout — n/d
                </div>
                <div className="rounded-lg border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                  2. Upsell in chat — n/d
                </div>
              </div>
            </SectionCard>

            <SectionCard title="I. User behavior">
              <p className="text-sm text-gray-500">
                Messaggi e giorni attivi sono solo lato client (
                <code className="rounded bg-gray-100 px-1">localStorage</code>).
                Per metriche aggregate servono eventi server-side o tabella
                dedicata.
              </p>
            </SectionCard>

            <div className="grid gap-6 lg:grid-cols-3">
              <SectionCard title="J. Abbonamenti attivi">
                <p className="text-sm text-gray-500">
                  Richiede integrazione Stripe (stato subscription). Non in{" "}
                  <code className="rounded bg-gray-100 px-1">analytics_events</code>.
                </p>
              </SectionCard>
              <SectionCard title="K. Abbonamenti cancellati">
                <p className="text-sm text-gray-500">
                  Richiede dati Stripe (cancellazioni).
                </p>
              </SectionCard>
              <SectionCard title="L. Durata media abbonamenti">
                <p className="text-sm text-gray-500">
                  Richiede cronologia subscription da Stripe.
                </p>
              </SectionCard>
            </div>

            <SectionCard title="M. Utenti con più revenue (periodo corrente)">
              <DataTable
                columns={["User id", "Primo acquisto (periodo)", "Revenue"]}
                rows={topSubsRows}
              />
            </SectionCard>

            <SectionCard title="N. Time to pay (signup → primo acquisto)">
              <p className="text-lg font-semibold text-black">
                {timeToPayH === null
                  ? "—"
                  : `${timeToPayH.toFixed(1)} ore (media ultimi 12 mesi)`}
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Calcolato su tutti gli utenti con almeno un signup e un purchase
                negli ultimi 12 mesi (indipendente dal filtro in alto).
              </p>
            </SectionCard>
          </>
        ) : null}

        <SectionCard title="Stripe Fiscal Report">
          <p className="mb-4 text-sm text-gray-500">
            Ricavi e ordini per paese (EUR, caricati da Stripe, aggregati per{" "}
            <code className="rounded bg-gray-100 px-1">country</code> sulla
            charge). Periodo fiscale in{" "}
            <span className="font-medium text-black">Europe/Rome</span>.
          </p>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium uppercase text-gray-500">
                Anno
                <select
                  value={stripeReportYear}
                  onChange={(e) =>
                    setStripeReportYear(Number.parseInt(e.target.value, 10))
                  }
                  className="min-w-[8rem] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-black shadow-sm"
                >
                  {stripeYearOptions().map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium uppercase text-gray-500">
                Mese
                <select
                  value={
                    stripeReportMonth === "all" ? "all" : String(stripeReportMonth)
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "all") setStripeReportMonth("all");
                    else setStripeReportMonth(Number.parseInt(v, 10));
                  }}
                  className="min-w-[10rem] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-black shadow-sm"
                >
                  <option value="all">Tutti (anno intero)</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium uppercase text-gray-500">
                Paese (ISO)
                <input
                  type="text"
                  value={stripeReportCountry}
                  onChange={(e) =>
                    setStripeReportCountry(e.target.value.toUpperCase())
                  }
                  placeholder="es. IT (opzionale)"
                  maxLength={2}
                  className="w-24 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-black uppercase shadow-sm placeholder:normal-case placeholder:text-gray-400"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void downloadStripeExport("csv")}
                className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-black shadow-sm transition hover:bg-gray-50"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void downloadStripeExport("detailed-csv")}
                className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-black shadow-sm transition hover:bg-gray-50"
              >
                Export CSV dettagliato
              </button>
              <button
                type="button"
                onClick={() => void downloadStripeJsonDetailed()}
                className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-black shadow-sm transition hover:bg-gray-50"
              >
                Export JSON dettagliato
              </button>
            </div>
          </div>
          {stripeReportLoading ? (
            <p className="text-sm text-gray-500">Caricamento Stripe…</p>
          ) : stripeReportError ? (
            <p className="text-sm text-rose-600">{stripeReportError}</p>
          ) : stripeReportRows.length === 0 ? (
            <p className="text-sm text-gray-500">
              Nessun dato EUR nel periodo selezionato.
            </p>
          ) : (
            <DataTable
              columns={["country", "revenue", "number of orders"]}
              rows={stripeReportRows.map((r) => [
                r.country,
                `${r.revenue.toFixed(2)} €`,
                r.orders,
              ])}
            />
          )}
        </SectionCard>
        <div style={{ display: "grid", gap: "16px" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
            }}
          >
            <LtvDashboard />
          </div>
          <div>
            <LtvCharts />
          </div>
        </div>
      </div>
    </main>
  );
}
