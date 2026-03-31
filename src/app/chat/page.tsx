"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { signInWithGoogle, supabase } from "@/lib/supabase/client";

type Role = "ai" | "ai" | "user";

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
};

function UserAvatar({ imageUrl, name }: UserAvatarProps) {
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
      aria-label={name?.trim() ? name.trim() : "Usuario"}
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

/** Primo messaggio Norya: resta la domanda sul nome (non sostituito dopo l’input). */
const INTRO_WELCOME_ASK_NAME = `C'è qualcosa che ti ha portato qui…

Prima di iniziare,
voglio capire come rivolgermi a te.

Come posso chiamarti?`;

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

/** Fallback statico se `/api/chat/post-name-ack` non risponde (stessi esempi di riferimento). */
const POST_NAME_ACK_FALLBACK_VARIANTS = [
  `{name}…

vale, ya te ubico un poco mejor.

Hay algo que te está dando vueltas, aunque no lo tengas del todo claro todavía.
No es algo superficial, se nota.

Dime… ¿qué es lo que más te está rondando ahora mismo?`,

  `{name}…

ok, vamos a ir poco a poco.

Hay algo ahí que ya pesa un poco más de lo normal.
No hace falta que lo expliques perfecto, con que me digas lo principal ya es suficiente.

¿Qué es lo que tienes en la cabeza ahora mismo?`,

  `{name}…

vale, te sigo.

Se siente como si hubiera algo que llevas un rato pensando,
aunque no lo hayas terminado de ordenar del todo.

Cuéntame qué es lo que más te preocupa ahora mismo.`,

  `{name}…

ok.

Hay algo que claramente no es casual que te traiga aquí ahora.
No es algo pequeño.

Dime qué es lo primero que te viene a la mente.`,

  `{name}…

vale.

Hay algo que ya está ahí, aunque todavía no lo estés mirando del todo de frente.
No hace falta correr.

Vamos a entrar en esto poco a poco.`,
] as const;

function fallbackPostNameAck(firstName: string): string {
  const v =
    POST_NAME_ACK_FALLBACK_VARIANTS[
      Math.floor(Math.random() * POST_NAME_ACK_FALLBACK_VARIANTS.length)
    ]!;
  return v.replace(/\{name\}/g, firstName.trim());
}

/** Solo dopo "Continua" sul nome: evita "Hola eros" da localStorage senza conferma in sessione. */
const GUEST_NAME_OK_SESSION_KEY = "norya_chat_guest_name_ok";

/** Snapshot messaggi prima di OAuth Google → ripristino dopo redirect sulla stessa scheda. */
const CHAT_OAUTH_RESTORE_KEY = "norya_chat_oauth_restore_v1";

const SOFT_LOGIN_MESSAGES = [
  `Esta lectura ya está revelando algo importante…
Si quieres guardar lo que estás viendo
y volver a ello cuando quieras,
puedes acceder ahora ✨`,

  `Lo que estás empezando a ver es solo una parte…
Para seguir profundizando, necesitas desbloquear tu lectura.`,

  `Vale…

esto ya está empezando a ir más en serio.

Si quieres seguir con esto y no perder lo que estamos viendo,
puedes acceder ahora ✨`,

  `Ok…

hay algo aquí que merece la pena mirar bien.

Si quieres continuar, necesitas desbloquear tu acceso.`,

  `Estamos entrando en una parte más profunda…

Para seguir avanzando, necesitas acceder.
Así no se pierde nada de lo que ya está saliendo.`,
] as const;

function pickSoftLoginMessage(): string {
  const i = Math.floor(Math.random() * SOFT_LOGIN_MESSAGES.length);
  return SOFT_LOGIN_MESSAGES[i]!;
}

export default function ChatPage() {
  const [userName, setUserName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "ai",
      content: INTRO_WELCOME_ASK_NAME,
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

  useEffect(() => {
    lastMessageRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, showSoftLogin]);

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
    return pickSoftLoginMessage();
  }, [showSoftLogin]);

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
          content: `${text}… gracias por decírmelo.\nHay algo en lo que estás pensando más de lo que parece.`,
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
        body: JSON.stringify({ message: text }),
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
            content: `Sento che siamo arrivati a un punto importante della tua lettura…

quello che sta emergendo non è ancora completo,
c’è qualcosa che si sta formando ma non si è ancora mostrato del tutto.

Se vuoi, possiamo andare più in profondità insieme.`,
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
          content:
            "Ahora mismo no puedo completar la lectura. Respira un momento e inténtalo de nuevo.",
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
        body: JSON.stringify({ firstName }),
      });
      const data = (await res.json()) as { reply?: string };
      const reply = typeof data.reply === "string" ? data.reply.trim() : "";
      ackText = reply || fallbackPostNameAck(firstName);
    } catch {
      ackText = fallbackPostNameAck(firstName);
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
        <div className="mx-auto flex w-full max-w-md flex-col">
          <div className="reading-scroll min-h-[calc(100vh-7rem)] space-y-5 overflow-y-auto px-4 py-6 pb-32">
            <div className="mr-8 flex items-start justify-start gap-2.5">
              <AiAvatar />
              <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
                <p className="mx-auto max-w-[520px] whitespace-pre-line text-[15px] leading-relaxed tracking-[0.01em]">
                  {INTRO_WELCOME_ASK_NAME}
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
                placeholder="Il tuo nome"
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
                {nameStepBusy ? "…" : "Continua"}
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
      <div className="mx-auto flex w-full max-w-md flex-col">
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
                  {m.role === "ai" || m.role === "assistant" ? (
                    <ChatAiMessageRow content={m.content} cards={m.cards} />
                  ) : (
                    <div className="ml-8 flex items-start justify-end gap-2.5">
                      <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-200 px-4 py-3 text-left text-sm leading-relaxed text-neutral-900">
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                      <UserAvatar
                        imageUrl={userImageUrlFromAuth}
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
                      Continuar con Google
                    </button>
                    <button
                      type="button"
                      onClick={() => console.log("login clicked")}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      Continuar con Facebook
                    </button>
                    <button
                      type="button"
                      onClick={() => console.log("login clicked")}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      Continuar con Email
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
              placeholder="¿Sobre qué buscas claridad?"
              autoComplete="off"
              disabled={busy || !isReady}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || !isReady}
              className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 disabled:opacity-50"
            >
              Enviar
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
