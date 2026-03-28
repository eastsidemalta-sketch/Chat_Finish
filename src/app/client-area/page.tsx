"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase/client";

import { clientAreaFetch } from "./api-client";

type SubscriptionPayload = {
  subscription: {
    id: string;
    status: string;
    cancel_at_period_end: boolean;
    current_period_end: number | null;
    current_period_start: number | null;
    items: Array<{
      price_id?: string;
      product_id?: string;
    }>;
  } | null;
  cached: {
    subscription_status?: string | null;
    stripe_customer_id?: string | null;
    stripe_subscription_id?: string | null;
    updated_at?: string | null;
  } | null;
};

type InvoiceRow = {
  id: string;
  number: string | null;
  status: string | null;
  amount_paid: number;
  currency: string;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  created: number;
};

function formatDate(ts: number | null) {
  if (ts == null) return "—";
  return new Date(ts * 1000).toLocaleString("it-IT");
}

export default function ClientAreaDashboardPage() {
  const [ready, setReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [subJson, setSubJson] = useState<SubscriptionPayload | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [sRes, iRes] = await Promise.all([
        clientAreaFetch("/api/billing/subscription"),
        clientAreaFetch("/api/billing/invoices"),
      ]);
      if (!sRes.ok) {
        const j = await sRes.json().catch(() => ({}));
        throw new Error(
          typeof j.error === "string" ? j.error : "Errore abbonamento",
        );
      }
      if (!iRes.ok) {
        const j = await iRes.json().catch(() => ({}));
        throw new Error(
          typeof j.error === "string" ? j.error : "Errore fatture",
        );
      }
      const sData = (await sRes.json()) as SubscriptionPayload;
      const iData = (await iRes.json()) as { invoices: InvoiceRow[] };
      setSubJson(sData);
      setInvoices(iData.invoices ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      setUserEmail(session?.user.email ?? null);
      setReady(true);
      if (session?.access_token) {
        await load();
      }
    })();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
      if (session?.access_token) void load();
      else {
        setSubJson(null);
        setInvoices([]);
      }
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [load]);

  async function handleCancel() {
    if (
      !confirm(
        "Confermi la cancellazione in fine periodo? (Puoi annullare prima della scadenza da Stripe se necessario.)",
      )
    ) {
      return;
    }
    setCancelBusy(true);
    setError(null);
    try {
      const res = await clientAreaFetch("/api/billing/cancel", {
        method: "POST",
        body: JSON.stringify({ cancelAtPeriodEnd: true }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof j.error === "string" ? j.error : "Cancellazione non riuscita",
        );
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    } finally {
      setCancelBusy(false);
    }
  }

  if (!ready) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
        <p className="text-sm opacity-80">Caricamento…</p>
      </main>
    );
  }

  if (!userEmail) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
        <h1 className="text-2xl font-semibold tracking-tight">Area clienti</h1>
        <p className="mt-3 text-sm opacity-85">
          Accedi per vedere abbonamento e fatture. Questa sezione è isolata dal
          resto dell&apos;app: usa il login principale del sito, poi torna qui.
        </p>
        <p className="mt-6 text-sm">
          <Link href="/" className="underline underline-offset-4">
            Torna alla home
          </Link>
        </p>
      </main>
    );
  }

  const sub = subJson?.subscription;
  const cached = subJson?.cached;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Area clienti</h1>
        <p className="text-sm opacity-75">{userEmail}</p>
      </header>

      <nav className="mt-6 flex flex-wrap gap-4 text-sm">
        <Link href="/client-area/tickets" className="underline underline-offset-4">
          Supporto / ticket
        </Link>
        <Link href="/" className="opacity-80 underline-offset-4 hover:underline">
          Home
        </Link>
      </nav>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}

      <section className="mt-8 rounded-xl border border-[color-mix(in_oklab,var(--foreground)_12%,transparent)] p-5">
        <h2 className="text-lg font-medium">Abbonamento</h2>
        {sub ? (
          <dl className="mt-4 grid gap-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="opacity-70">Stato (Stripe)</dt>
              <dd className="font-medium">{sub.status}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="opacity-70">Fine periodo</dt>
              <dd>{formatDate(sub.current_period_end)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="opacity-70">Cancellazione a fine periodo</dt>
              <dd>{sub.cancel_at_period_end ? "Sì" : "No"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="opacity-70">ID</dt>
              <dd className="break-all font-mono text-xs opacity-90">
                {sub.id}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm opacity-80">
            Nessun abbonamento Stripe collegato al profilo (o sync non ancora
            avvenuto via webhook).
          </p>
        )}
        {cached?.subscription_status ? (
          <p className="mt-4 text-xs opacity-60">
            Cache interna stato: {cached.subscription_status} · aggiornato{" "}
            {cached.updated_at
              ? new Date(cached.updated_at).toLocaleString("it-IT")
              : "—"}
          </p>
        ) : null}
        {sub && sub.status !== "canceled" ? (
          <button
            type="button"
            disabled={cancelBusy || sub.cancel_at_period_end}
            onClick={() => void handleCancel()}
            className="mt-6 rounded-lg border border-[color-mix(in_oklab,var(--foreground)_25%,transparent)] px-4 py-2 text-sm font-medium disabled:opacity-40"
          >
            {sub.cancel_at_period_end
              ? "Già in cancellazione a fine periodo"
              : cancelBusy
                ? "Invio…"
                : "Cancella a fine periodo"}
          </button>
        ) : null}
      </section>

      <section className="mt-8 rounded-xl border border-[color-mix(in_oklab,var(--foreground)_12%,transparent)] p-5">
        <h2 className="text-lg font-medium">Fatture</h2>
        {invoices.length === 0 ? (
          <p className="mt-3 text-sm opacity-80">Nessuna fattura da mostrare.</p>
        ) : (
          <ul className="mt-4 space-y-3 text-sm">
            {invoices.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-col gap-1 border-b border-[color-mix(in_oklab,var(--foreground)_8%,transparent)] pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-medium">
                    {inv.number ?? inv.id.slice(0, 8)} · {inv.status}
                  </span>
                  <span className="ml-2 opacity-70">
                    {(inv.amount_paid / 100).toFixed(2)} {inv.currency.toUpperCase()}
                  </span>
                </div>
                <div className="flex flex-wrap gap-3">
                  {inv.hosted_invoice_url ? (
                    <a
                      href={inv.hosted_invoice_url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-4"
                    >
                      Apri su Stripe
                    </a>
                  ) : null}
                  {inv.invoice_pdf ? (
                    <a
                      href={inv.invoice_pdf}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-4"
                    >
                      PDF
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
