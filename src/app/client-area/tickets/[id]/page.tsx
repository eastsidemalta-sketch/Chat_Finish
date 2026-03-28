"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase/client";

import { clientAreaFetch } from "../../api-client";

type TicketDetail = {
  id: string;
  subject: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  body: string;
  is_staff: boolean;
  created_at: string;
  user_id: string;
};

export default function ClientAreaTicketDetailPage() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";

  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const res = await clientAreaFetch(`/api/client-area/tickets/${id}`);
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof j.error === "string" ? j.error : "Ticket non trovato",
        );
      }
      setTicket(j.ticket as TicketDetail);
      setMessages((j.messages as MessageRow[]) ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
      setTicket(null);
      setMessages([]);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      setSignedIn(!!session?.access_token);
      setReady(true);
      if (session?.access_token && id) await load();
    })();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session?.access_token);
      if (session?.access_token && id) void load();
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [id, load]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || !id) return;
    setSending(true);
    setError(null);
    try {
      const res = await clientAreaFetch(
        `/api/client-area/tickets/${id}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ body: text }),
        },
      );
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof j.error === "string" ? j.error : "Invio non riuscito",
        );
      }
      setBody("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore");
    } finally {
      setSending(false);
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
        <p className="text-sm opacity-85">Accesso richiesto.</p>
        <p className="mt-4 text-sm">
          <Link href="/client-area/tickets" className="underline underline-offset-4">
            Torna ai ticket
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-[var(--foreground)]">
      <nav className="text-sm">
        <Link href="/client-area/tickets" className="underline underline-offset-4">
          ← Ticket
        </Link>
      </nav>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}

      {ticket ? (
        <>
          <header className="mt-6">
            <h1 className="text-2xl font-semibold tracking-tight">
              {ticket.subject}
            </h1>
            <p className="mt-3 text-xs uppercase opacity-70">{ticket.status}</p>
          </header>

          <ul className="mt-8 space-y-4">
            {messages.map((m) => (
              <li
                key={m.id}
                className={`rounded-xl border px-4 py-3 text-sm ${
                  m.is_staff
                    ? "border-violet-500/35 bg-violet-500/10"
                    : "border-[color-mix(in_oklab,var(--foreground)_12%,transparent)]"
                }`}
              >
                <p className="text-xs opacity-60">
                  {m.is_staff ? "Staff" : "Tu"} ·{" "}
                  {new Date(m.created_at).toLocaleString("it-IT")}
                </p>
                <p className="mt-2 whitespace-pre-wrap">{m.body}</p>
              </li>
            ))}
          </ul>

          {ticket.status === "closed" ? (
            <p className="mt-6 text-sm opacity-75">Questo ticket è chiuso.</p>
          ) : (
            <form
              onSubmit={(e) => void handleSend(e)}
              className="mt-8 rounded-xl border border-[color-mix(in_oklab,var(--foreground)_12%,transparent)] p-5"
            >
              <label className="block text-sm">
                <span className="opacity-80">Messaggio</span>
                <textarea
                  className="mt-1 min-h-[120px] w-full rounded-lg border border-[color-mix(in_oklab,var(--foreground)_18%,transparent)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  maxLength={8000}
                />
              </label>
              <button
                type="submit"
                disabled={sending}
                className="mt-4 rounded-lg border border-[color-mix(in_oklab,var(--foreground)_25%,transparent)] px-4 py-2 text-sm font-medium disabled:opacity-40"
              >
                {sending ? "Invio…" : "Invia"}
              </button>
            </form>
          )}
        </>
      ) : !error ? (
        <p className="mt-8 text-sm opacity-80">Caricamento ticket…</p>
      ) : null}
    </main>
  );
}
