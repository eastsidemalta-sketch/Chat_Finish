"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase/client";

import { clientAreaFetch } from "../api-client";

type TicketSummary = {
  id: string;
  subject: string;
  status: string;
  created_at: string;
  updated_at: string;
};

export default function ClientAreaTicketsPage() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [firstMessage, setFirstMessage] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await clientAreaFetch("/api/client-area/tickets");
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof j.error === "string" ? j.error : "Errore caricamento ticket",
        );
      }
      setTickets((j.tickets as TicketSummary[]) ?? []);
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
      setSignedIn(!!session?.access_token);
      setReady(true);
      if (session?.access_token) await load();
    })();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session?.access_token);
      if (session?.access_token) void load();
      else setTickets([]);
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const subj = subject.trim();
    if (!subj) return;
    setCreating(true);
    setError(null);
    try {
      const res = await clientAreaFetch("/api/client-area/tickets", {
        method: "POST",
        body: JSON.stringify({ subject: subj }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.id) {
        throw new Error(
          typeof j.error === "string" ? j.error : "Creazione ticket fallita",
        );
      }
      const ticketId = j.id as string;
      const msg = firstMessage.trim();
      if (msg) {
        const mRes = await clientAreaFetch(
          `/api/client-area/tickets/${ticketId}/messages`,
          {
            method: "POST",
            body: JSON.stringify({ body: msg }),
          },
        );
        if (!mRes.ok) {
          const mj = await mRes.json().catch(() => ({}));
          throw new Error(
            typeof mj.error === "string"
              ? mj.error
              : "Ticket creato ma messaggio non inviato",
          );
        }
      }
      setSubject("");
      setFirstMessage("");
      await load();
      window.location.href = `/client-area/tickets/${ticketId}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore");
    } finally {
      setCreating(false);
    }
  }

  if (!ready) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
        <p className="text-sm opacity-80">Caricamento…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
        <h1 className="text-2xl font-semibold tracking-tight">Ticket</h1>
        <p className="mt-3 text-sm opacity-85">
          Effettua l&apos;accesso sul sito principale, poi torna qui.
        </p>
        <p className="mt-6 text-sm">
          <Link href="/client-area" className="underline underline-offset-4">
            Area clienti
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Ticket</h1>
        <Link
          href="/client-area"
          className="text-sm opacity-80 underline-offset-4 hover:underline"
        >
          Dashboard
        </Link>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="mt-8 rounded-xl border border-[color-mix(in_oklab,var(--foreground)_12%,transparent)] p-5"
      >
        <h2 className="text-lg font-medium">Nuovo ticket</h2>
        <label className="mt-4 block text-sm">
          <span className="opacity-80">Oggetto</span>
          <input
            className="mt-1 w-full rounded-lg border border-[color-mix(in_oklab,var(--foreground)_18%,transparent)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
            maxLength={200}
          />
        </label>
        <label className="mt-4 block text-sm">
          <span className="opacity-80">Primo messaggio (opzionale)</span>
          <textarea
            className="mt-1 min-h-[100px] w-full rounded-lg border border-[color-mix(in_oklab,var(--foreground)_18%,transparent)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
            value={firstMessage}
            onChange={(e) => setFirstMessage(e.target.value)}
            maxLength={8000}
          />
        </label>
        <button
          type="submit"
          disabled={creating}
          className="mt-4 rounded-lg border border-[color-mix(in_oklab,var(--foreground)_25%,transparent)] px-4 py-2 text-sm font-medium disabled:opacity-40"
        >
          {creating ? "Invio…" : "Crea ticket"}
        </button>
      </form>

      <section className="mt-10">
        <h2 className="text-lg font-medium">I tuoi ticket</h2>
        {tickets.length === 0 ? (
          <p className="mt-3 text-sm opacity-80">Nessun ticket ancora.</p>
        ) : (
          <ul className="mt-4 space-y-2 text-sm">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/client-area/tickets/${t.id}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-[color-mix(in_oklab,var(--foreground)_10%,transparent)] px-3 py-2 hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)]"
                >
                  <span className="font-medium">{t.subject}</span>
                  <span className="text-xs uppercase opacity-70">{t.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
