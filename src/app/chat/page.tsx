"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useLocale } from "@/contexts/locale-context";
import { FALLBACK_LOCALE } from "@/lib/i18n/config";
import { detectLocaleFromUserText } from "@/lib/i18n/detect-language";
import {
  pickPostNameFallback,
  pickSoftLoginCopy,
  tChat,
} from "@/lib/i18n/dictionaries";
import { signInWithGoogle, supabase } from "@/lib/supabase/client";

type Role = "ai" | "user";

type TarotCardInMessage = {
  name: string;
  image: string;
};

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  cards?: TarotCardInMessage[];
};

function newId(): string {
  return crypto.randomUUID();
}

function avatarInitialsFromName(name: string | null | undefined): string {
  const s = name?.trim();
  if (!s) return "?";
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (
      parts[0]!.slice(0, 1) + parts[parts.length - 1]!.slice(0, 1)
    ).toUpperCase();
  }
  const one = parts[0] ?? s;
  return one.slice(0, Math.min(2, one.length)).toUpperCase();
}

const AI_AVATAR_SRC = "/maga.jpg";

function AiAvatar() {
  return (
    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-white/15">
      <Image
        src={AI_AVATAR_SRC}
        alt=""
        width={36}
        height={36}
        className="h-full w-full object-cover"
        sizes="36px"
      />
    </div>
  );
}

type UserAvatarProps = {
  imageUrl?: string | null;
  name: string | null | undefined;
  fallbackLabel: string;
};

function UserAvatar({ imageUrl, name, fallbackLabel }: UserAvatarProps) {
  const initials = avatarInitialsFromName(name);
  if (imageUrl) {
    return (
      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-white/15">
        <Image
          src={imageUrl}
          alt=""
          width={36}
          height={36}
          className="h-full w-full object-cover"
          sizes="36px"
        />
      </div>
    );
  }
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-600 text-[11px] font-semibold uppercase tracking-wide text-neutral-100 ring-1 ring-white/15"
      aria-label={name?.trim() ? name.trim() : fallbackLabel}
    >
      {initials}
    </div>
  );
}

function ChatAiMessageRow({
  content,
  cards,
}: {
  content: string;
  cards?: TarotCardInMessage[];
}) {
  return (
    <div className="mr-8 flex items-start justify-start gap-2.5">
      <AiAvatar />
      <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
        <p className="mx-auto max-w-[520px] whitespace-pre-line text-[15px] leading-relaxed tracking-[0.01em]">
          {content}
        </p>
        {(cards?.length ?? 0) > 0 && (
          <div style={{ marginTop: "10px", display: "flex", gap: "8px" }}>
            {(cards ?? []).map((card, index) => (
              <img
                key={index}
                src={card.image}
                alt={card.name}
                style={{
                  width: "120px",
                  borderRadius: "8px",
                  objectFit: "cover",
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function displayNameFromUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const meta = user.user_metadata ?? {};
  const full =
    typeof meta.full_name === "string" ? meta.full_name.trim() : "";
  const name = typeof meta.name === "string" ? meta.name.trim() : "";
  const fromEmail = user.email?.split("@")[0]?.trim() ?? "";
  return full || name || fromEmail || "amigo";
}

/** Nome per il saluto: solo metadata (no email); vuoto → chiedi il nome in chat. */
function chatNameFromSessionUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const meta = user.user_metadata ?? {};
  const full =
    typeof meta.full_name === "string" ? meta.full_name.trim() : "";
  const name = typeof meta.name === "string" ? meta.name.trim() : "";
  if (full) return full.split(/\s+/).filter(Boolean)[0] ?? "";
  if (name) return name.split(/\s+/).filter(Boolean)[0] ?? "";
  return "";
}

const SINGLE_WORD_GREETING_DENY = new Set([
  "hola",
  "hey",
  "hello",
  "gracias",
  "ok",
  "si",
  "sí",
  "bueno",
  "buena",
]);

/** Heurística locale: possibile nome (1–2 parole, senza punteggiatura “forte”). */
function looksLikeShortName(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 48) return false;
  if (/[.!?,;:0-9@/]/.test(t)) return false;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 2) return false;
  if (
    words.length === 1 &&
    SINGLE_WORD_GREETING_DENY.has(words[0].toLowerCase())
  ) {
    return false;
  }
  return words.every((w) => /^[\p{L}'’-]+$/u.test(w));
}

/** Solo dopo "Continua" sul nome: evita "Hola eros" da localStorage senza conferma in sessione. */
const GUEST_NAME_OK_SESSION_KEY = "norya_chat_guest_name_ok";

/** Snapshot messaggi prima di OAuth Google → ripristino dopo redirect sulla stessa scheda. */
const CHAT_OAUTH_RESTORE_KEY = "norya_chat_oauth_restore_v1";

export default function ChatPage() {
  const { locale, setLocale } = useLocale();
  const [userName, setUserName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "ai",
      content: tChat(FALLBACK_LOCALE, "introWelcome"),
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [nameStepBusy, setNameStepBusy] = useState(false);
  /** Nome da sessione / primo messaggio (avatar, saluto); separato dal nome salvato in onboarding. */
  const [chatDisplayName, setChatDisplayName] = useState("");
  /** Per iniziali avatar se non c’è ancora un nome “di chat”. */
  const [avatarFallbackName, setAvatarFallbackName] = useState("");
  const [userImageUrlFromAuth] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [showTyping, setShowTyping] = useState(false);
  const lastMessageRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesContentRef = useRef<HTMLDivElement | null>(null);
  /** Ancora in fondo al thread: scrollIntoView più stabile di scrollHeight dopo reflow testo. */
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const resizeScrollRafRef = useRef<number | null>(null);
  const paywallRedirectScheduledRef = useRef(false);
  const firstUserMessageRef = useRef(true);
  const [isReady, setIsReady] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [showSoftLogin, setShowSoftLogin] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  /** Ospite: mostra nome nel welcome/avatar solo se confermato in questa sessione (non solo da localStorage). */
  const [guestWelcomeOk, setGuestWelcomeOk] = useState(false);
  /** Evita di riaprire login soft subito dopo restore post-OAuth (prima che isLogged sia true). */
  const [chatRestoredFromOAuth, setChatRestoredFromOAuth] = useState(false);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length !== 1 || prev[0]?.id !== "welcome") return prev;
      return [{ ...prev[0], content: tChat(locale, "introWelcome") }];
    });
  }, [locale]);

  useEffect(() => {
    const saved = localStorage.getItem("user_name");
    if (saved) setUserName(saved);
    try {
      if (sessionStorage.getItem(GUEST_NAME_OK_SESSION_KEY) === "1") {
        setGuestWelcomeOk(true);
      }
    } catch {
      // ignore
    }
  }, []);

  /** Dopo redirect Google: ripristina i messaggi persi al reload (stessa scheda, sessionStorage). */
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CHAT_OAUTH_RESTORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { messages?: unknown };
      const arr = parsed?.messages;
      if (!Array.isArray(arr) || arr.length === 0) {
        sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
        return;
      }
      const cleaned: ChatMessage[] = arr.filter(
        (m): m is ChatMessage =>
          !!m &&
          typeof m === "object" &&
          typeof (m as ChatMessage).id === "string" &&
          typeof (m as ChatMessage).role === "string" &&
          typeof (m as ChatMessage).content === "string",
      );
      if (cleaned.length === 0) {
        sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
        return;
      }
      setMessages(cleaned);
      setShowSoftLogin(false);
      setChatRestoredFromOAuth(true);
      sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
    } catch {
      try {
        sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (isLogged) setChatRestoredFromOAuth(false);
  }, [isLogged]);

  useEffect(() => {
    const t = setTimeout(() => setIsReady(true), 600);
    return () => clearTimeout(t);
  }, []);

  /** Nome da sessione solo se il JWT è valido (getSession da solo può essere obsoleto). */
  useEffect(() => {
    function applyUserFromAuth(user: Parameters<typeof chatNameFromSessionUser>[0]) {
      setIsLogged(true);
      setChatDisplayName(chatNameFromSessionUser(user));
      setAvatarFallbackName(displayNameFromUser(user));
    }

    function clearAuthDisplay() {
      setIsLogged(false);
      setChatDisplayName("");
      setAvatarFallbackName("");
    }

    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) applyUserFromAuth(user);
      else clearAuthDisplay();
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void (async () => {
        if (!session?.user) {
          clearAuthDisplay();
          return;
        }
        const { data: { user } } = await supabase.auth.getUser();
        if (user) applyUserFromAuth(user);
        else clearAuthDisplay();
      })();
    });

    return () => subscription.unsubscribe();
  }, []);

  const scrollChatToBottom = useCallback(() => {
    const container = scrollContainerRef.current;
    const end = scrollEndRef.current;
    if (end) {
      end.scrollIntoView({ block: "end", behavior: "auto", inline: "nearest" });
    }
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, []);

  /**
   * ResizeObserver (carte, immagini, reflow testo): debounce a 1 frame per burst.
   */
  useLayoutEffect(() => {
    if (userName === null) return;
    const container = scrollContainerRef.current;
    const content = messagesContentRef.current;
    if (!container || !content) return;

    const ro = new ResizeObserver(() => {
      if (resizeScrollRafRef.current != null) {
        cancelAnimationFrame(resizeScrollRafRef.current);
      }
      resizeScrollRafRef.current = requestAnimationFrame(() => {
        resizeScrollRafRef.current = null;
        scrollChatToBottom();
      });
    });
    ro.observe(content);

    return () => {
      ro.disconnect();
      if (resizeScrollRafRef.current != null) {
        cancelAnimationFrame(resizeScrollRafRef.current);
        resizeScrollRafRef.current = null;
      }
    };
  }, [userName, scrollChatToBottom]);

  /**
   * Ogni nuovo messaggio / typing / login soft: doppio rAF + microtask per layout testo lungo.
   */
  useLayoutEffect(() => {
    if (userName === null) return;
    scrollChatToBottom();
    requestAnimationFrame(() => {
      scrollChatToBottom();
      requestAnimationFrame(() => {
        scrollChatToBottom();
        queueMicrotask(scrollChatToBottom);
      });
    });
  }, [messages, showSoftLogin, showTyping, userName, scrollChatToBottom]);

  /** Input fuori dall’area osservata: resta un piccolo scroll mentre si scrive. */
  useEffect(() => {
    if (userName === null) return;
    scrollChatToBottom();
  }, [input, userName, scrollChatToBottom]);

  /** Ospite non loggato: dopo l’ultima IA c’è almeno un messaggio utente prima del login soft. */
  useEffect(() => {
    if (isLogged || showSoftLogin || chatRestoredFromOAuth) return;
    const last = messages[messages.length - 1];
    if (
      messages.length >= 10 &&
      last?.role === "user"
    ) {
      setShowSoftLogin(true);
    }
  }, [messages, showSoftLogin, isLogged, chatRestoredFromOAuth]);

  const softLoginMessage = useMemo(() => {
    if (!showSoftLogin) return "";
    return pickSoftLoginCopy(locale);
  }, [showSoftLogin, locale]);

  const handlePaywallRedirect = useCallback(() => {
    if (paywallRedirectScheduledRef.current) return;
    paywallRedirectScheduledRef.current = true;
    setTimeout(() => {
      window.location.href = "/paywall";
    }, 800 + Math.random() * 400);
  }, []);

  async function sendMessage(message: string, force = false) {
    if (!message.trim()) return;
    if (!isReady) return;
    const text = message.trim();
    if (!text || (busy && !force)) return;
    setMessages((prev) => [
      ...prev,
      { id: newId(), role: "user" as const, content: text },
    ]);

    /** Lingua per l'API: stesso turno del messaggio (evita race con setState React). */
    const detectedLocale = detectLocaleFromUserText(text);
    const apiLocale = detectedLocale ?? locale;
    if (detectedLocale && detectedLocale !== locale) {
      queueMicrotask(() => {
        setLocale(detectedLocale);
      });
    }
    const isFirstMessageName =
      firstUserMessageRef.current &&
      !chatDisplayName.trim() &&
      !(userName?.trim()) &&
      looksLikeShortName(text);
    if (isFirstMessageName) {
      setChatDisplayName(text.trim());
    }
    firstUserMessageRef.current = false;
    setInput("");
    setBusy(true);
    if (isFirstMessageName) {
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "ai" as const,
          content: `${text.trim()}${tChat(locale, "firstNameAck")}`,
        },
      ]);
    }

    setIsTyping(true);
    setShowTyping(true);

    try {
      let session = (await supabase.auth.getSession()).data.session;
      let token = session?.access_token;
      if (!token) {
        await new Promise((r) => setTimeout(r, 400));
        session = (await supabase.auth.getSession()).data.session;
        token = session?.access_token;
      }
     if (!token) {
  console.log("Guest mode");
}

      const { data: sessionData } = await supabase.auth.getSession();
      token = sessionData.session?.access_token;

      let res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({ message: text, locale: apiLocale }),
      });

      console.log("[chat] /api/chat response status", res.status);

      let data = {} as {
        type?: string;
        reply?: string;
        error?: string;
        cards?: TarotCardInMessage[];
      };
      try {
        data = (await res.json()) as {
          type?: string;
          reply?: string;
          error?: string;
          cards?: TarotCardInMessage[];
        };
      } catch (e) {
        console.error("[chat] empty or invalid JSON response");
      }

      console.log("[chat] /api/chat response JSON", data);

      // retry logic (temporaneamente disabilitato)
      // if (data.error === "Failed to read user") {
      //   await new Promise((r) => setTimeout(r, 400));
      //   res = await fetch("/api/chat", {
      //     method: "POST",
      //     headers: {
      //       "Content-Type": "application/json",
      //       Authorization: `Bearer ${token}`,
      //     },
      //     body: JSON.stringify({ message: text }),
      //   });
      //   console.log("[chat] /api/chat response status (retry)", res.status);
      //   try {
      //     data = (await res.json()) as {
      //       type?: string;
      //       reply?: string;
      //       error?: string;
      //       cards?: TarotCardInMessage[];
      //     };
      //   } catch (e) {
      //     console.error("[chat] empty or invalid JSON response");
      //   }
      //   console.log("[chat] /api/chat response JSON (retry)", data);
      // }

      if (!res.ok) {
        console.error("API ERROR RESPONSE:", data);
        throw new Error(data.error ?? "request failed");
      }

      if (data.type === "PAYWALL") {
        console.log("PAYWALL TRIGGERED");

        setMessages((prev) => [
          ...prev,
          {
            id: newId(),
            role: "ai",
            content: tChat(locale, "paywallInline"),
          },
        ]);

        setShowPaywall(true);
        handlePaywallRedirect();
        return;
      }

      if (data.type !== "MESSAGE" || !data.reply?.trim()) {
        throw new Error("Invalid response");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "ai",
          content: data.reply!.trim(),
          ...(data.cards && data.cards.length > 0
            ? { cards: data.cards }
            : {}),
        },
      ]);
    } catch (e) {
      console.error("[chat] /api/chat request error", e);
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "ai",
          content: tChat(locale, "errorGeneric"),
        },
      ]);
    } finally {
      setTimeout(() => {
        setShowTyping(false);
        setIsTyping(false);
      }, 150);
      setBusy(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;

    await sendMessage(input);
  }

  async function handleNameStepSubmit() {
    const v = nameInput.trim();
    if (!v || nameStepBusy) return;
    localStorage.setItem("user_name", v);
    try {
      sessionStorage.setItem(GUEST_NAME_OK_SESSION_KEY, "1");
    } catch {
      // ignore
    }
    setGuestWelcomeOk(true);
    const firstName = v.split(/\s+/)[0] ?? v;
    setNameStepBusy(true);
    let ackText: string;
    try {
      const res = await fetch("/api/chat/post-name-ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, locale }),
      });
      const data = (await res.json()) as { reply?: string };
      const reply = typeof data.reply === "string" ? data.reply.trim() : "";
      ackText = reply || pickPostNameFallback(locale, firstName);
    } catch {
      ackText = pickPostNameFallback(locale, firstName);
    } finally {
      setNameStepBusy(false);
    }
    setMessages((prev) => [
      ...prev,
      { id: newId(), role: "user", content: v },
      { id: newId(), role: "ai", content: ackText },
    ]);
    setUserName(v);
  }

  if (userName === null) {
    return (
      <main
        className="
        bg-[#F7F7F8]
        min-h-screen
        flex flex-col items-center justify-center
        px-6
      "
      >
        <div className="mx-auto flex min-h-0 w-full max-w-md flex-col">
          <div className="reading-scroll min-h-[calc(100vh-7rem)] space-y-5 overflow-y-auto px-4 py-6 pb-32">
            <div className="mr-8 flex items-start justify-start gap-2.5">
              <AiAvatar />
              <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
                <p className="mx-auto max-w-[520px] whitespace-pre-line text-[15px] leading-relaxed tracking-[0.01em]">
                  {tChat(locale, "introWelcome")}
                </p>
              </div>
            </div>
          </div>
          <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-white/10 bg-black/80 px-4 pt-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
            <div className="mx-auto flex max-w-md gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (!nameStepBusy) void handleNameStepSubmit();
                  }
                }}
                placeholder={tChat(locale, "namePlaceholder")}
                autoComplete="name"
                disabled={nameStepBusy}
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => void handleNameStepSubmit()}
                disabled={!nameInput.trim() || nameStepBusy}
                className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 disabled:opacity-60"
              >
                {nameStepBusy
                  ? tChat(locale, "nameContinueLoading")
                  : tChat(locale, "nameContinue")}
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      className="
        bg-[#F7F7F8]
        min-h-screen
        flex flex-col items-center justify-center
        px-6
      "
    >
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-col">
        <div
          ref={scrollContainerRef}
          className="reading-scroll min-h-[calc(100vh-7rem)] space-y-5 overflow-y-auto px-4 py-6 pb-32"
        >
          <div ref={messagesContentRef} className="space-y-5">
            {messages.map((m, index) => {
              const isLast =
                index === messages.length - 1 && !showSoftLogin;
              return (
                <div
                  key={m.id}
                  ref={isLast ? lastMessageRef : undefined}
                >
                  {m.role === "ai" ? (
                    <ChatAiMessageRow content={m.content} cards={m.cards} />
                  ) : (
                    <div className="ml-8 flex items-start justify-end gap-2.5">
                      <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-200 px-4 py-3 text-left text-sm leading-relaxed text-neutral-900">
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                      <UserAvatar
                        imageUrl={userImageUrlFromAuth}
                        fallbackLabel={tChat(locale, "avatarFallback")}
                        name={
                          isLogged
                            ? chatDisplayName.trim() ||
                              avatarFallbackName.trim() ||
                              null
                            : guestWelcomeOk
                              ? userName?.trim() || null
                              : null
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
            {showSoftLogin && (
              <div
                ref={lastMessageRef}
                className="mr-8 flex items-start justify-start gap-2.5"
              >
                <AiAvatar />
                <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
                  <p className="mx-auto max-w-[520px] whitespace-pre-line text-[15px] leading-relaxed tracking-[0.01em]">
                    {softLoginMessage}
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          sessionStorage.setItem(
                            CHAT_OAUTH_RESTORE_KEY,
                            JSON.stringify({ messages }),
                          );
                        } catch {
                          // ignore
                        }
                        void signInWithGoogle();
                      }}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      {tChat(locale, "softLoginGoogle")}
                    </button>
                    <button
                      type="button"
                      onClick={() => console.log("login clicked")}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      {tChat(locale, "softLoginFacebook")}
                    </button>
                    <button
                      type="button"
                      onClick={() => console.log("login clicked")}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      {tChat(locale, "softLoginEmail")}
                    </button>
                  </div>
                </div>
              </div>
            )}
            {showTyping && (
              <div
                className={`
                transition-opacity duration-150
                ${isTyping ? "opacity-100" : "opacity-0"}
              `}
                aria-live="polite"
                aria-busy={isTyping}
              >
                <div className="flex gap-1 px-2 py-2">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/40 [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/40 [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/40 [animation-delay:300ms]" />
                </div>
              </div>
            )}
            <div
              ref={scrollEndRef}
              className="pointer-events-none h-px w-full shrink-0"
              aria-hidden
            />
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-white/10 bg-black/80 px-4 pt-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <form
            className="mx-auto flex max-w-md gap-2"
            onSubmit={(e) => void handleSend(e)}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tChat(locale, "inputPlaceholder")}
              autoComplete="off"
              disabled={busy || !isReady}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || !isReady}
              className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 disabled:opacity-50"
            >
              {tChat(locale, "send")}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
