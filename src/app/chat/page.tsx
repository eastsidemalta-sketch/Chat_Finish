"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type ChatMessage = { role: "user" | "assistant"; content: string };

export default function ChatPage() {
  const [user, setUser] = useState<{ email?: string | null } | null>(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const checkUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        window.location.href = "/";
      } else {
        setUser(session.user);
      }
    };

    void checkUser();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError(null);
    const newMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed },
    ];
    setMessages(newMessages);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };

      if (!res.ok) {
        setError(data.error ?? "Richiesta non riuscita");
        setMessages(messages);
        return;
      }

      const reply = data.reply ?? "";
      setMessages([...newMessages, { role: "assistant", content: reply }]);
    } catch {
      setError("Errore di rete");
      setMessages(messages);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F8] text-neutral-600">
        Loading...
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-[#F7F7F8] text-neutral-900">
      <header className="flex shrink-0 items-center justify-between border-b border-neutral-200/80 bg-white/90 px-4 py-3 backdrop-blur-md">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight">
            NORYA
          </h1>
          <p className="truncate text-xs text-neutral-500">
            {user.email ?? "Sessione attiva"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-700 transition hover:bg-neutral-50"
        >
          Esci
        </button>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 py-6">
          {messages.length === 0 && !sending && (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-neutral-200 bg-white/60 px-6 py-16 text-center">
              <p className="text-lg font-medium text-neutral-800">
                Inizia una conversazione
              </p>
              <p className="max-w-md text-sm leading-relaxed text-neutral-500">
                Scrivi un messaggio qui sotto. Le risposte sono generate da un
                modello di linguaggio (OpenAI).
              </p>
            </div>
          )}

          <div className="mx-auto flex max-w-3xl flex-col gap-6">
            {messages.map((m, i) => (
              <div
                key={i}
                className={
                  m.role === "user"
                    ? "flex justify-end"
                    : "flex justify-start"
                }
              >
                <div
                  className={
                    m.role === "user"
                      ? "max-w-[min(85%,28rem)] rounded-2xl rounded-br-md bg-neutral-900 px-4 py-3 text-[15px] leading-relaxed text-white shadow-sm"
                      : "max-w-[min(85%,28rem)] rounded-2xl rounded-bl-md border border-neutral-200/80 bg-white px-4 py-3 text-[15px] leading-relaxed text-neutral-800 shadow-sm"
                  }
                >
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-neutral-200/80 bg-white px-4 py-3 text-sm text-neutral-500 shadow-sm">
                  <span className="inline-flex gap-1">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-neutral-400" />
                  </span>
                  <span>Sto pensando…</span>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        <div className="shrink-0 border-t border-neutral-200/80 bg-white/95 px-4 py-4 backdrop-blur-md">
          <div className="mx-auto flex max-w-3xl gap-2">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder="Messaggio… (Invio per inviare, Maiusc+Invio per a capo)"
              className="max-h-40 min-h-[48px] flex-1 resize-none rounded-xl border border-neutral-200 bg-white px-4 py-3 text-[15px] leading-relaxed text-neutral-900 shadow-inner outline-none ring-neutral-400/20 placeholder:text-neutral-400 focus:border-neutral-300 focus:ring-2"
              disabled={sending}
            />
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={sending || !input.trim()}
              className="shrink-0 self-end rounded-xl bg-neutral-900 px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Invia
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
