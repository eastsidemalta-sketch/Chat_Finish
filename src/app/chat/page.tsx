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
import { introWelcomeReplyMatchesLocale } from "@/lib/i18n/intro-welcome-validate";
import { detectLocaleFromUserText } from "@/lib/i18n/detect-language";
import {
  computeWillDrawCard,
  detectTimeframe,
  detectTopic,
  type ChatSyncPayload,
} from "@/lib/chat-endpoint/compute-will-draw-card";
import {
  normalizePostNameAckReply,
  POST_NAME_ACK_MIN_REPLY_CHARS,
  postNameAckContainsFirstName,
  postNameAckMisusesClientNameAsThirdParty,
} from "@/lib/chat-endpoint/sanitize-post-name-ack";
import {
  formatCardDrawnCaption,
  formatChatFirstNameAck,
  pickPostNameFallback,
  pickSoftLoginCopy,
  tChat,
} from "@/lib/i18n/dictionaries";
import type { AppLocale } from "@/lib/i18n/config";
import { signInWithGoogle, supabase } from "@/lib/supabase/client";
import {
  captureAcquisitionFromSearch,
  getStoredAcquisitionForApi,
  trackPurchase,
} from "@/lib/tracking";

/** Allineato a POST /api/chat: nuovo valore dopo logout/login → stessa carta può uscire di nuovo. */
const CHAT_DRAW_SESSION_STORAGE_KEY = "norya_chat_draw_session_id";
const CHAT_SESSION_CARD_COUNT_KEY = "norya_session_card_count";

function getSessionCardCount(): number {
  if (typeof window === "undefined") return 0;
  try {
    return parseInt(sessionStorage.getItem(CHAT_SESSION_CARD_COUNT_KEY) ?? "0", 10) || 0;
  } catch { return 0; }
}

function incrementSessionCardCount(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(CHAT_SESSION_CARD_COUNT_KEY, String(getSessionCardCount() + 1));
  } catch { /* ignore */ }
}

function resetSessionCardCount(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(CHAT_SESSION_CARD_COUNT_KEY, "0");
  } catch { /* ignore */ }
}

function getChatDrawSessionIdForApi(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    let id = sessionStorage.getItem(CHAT_DRAW_SESSION_STORAGE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(CHAT_DRAW_SESSION_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

type Role = "ai" | "user";

type TarotCardInMessage = {
  name: string;
  image: string;
  /** Nome localizzato allineato all’immagine (da API). */
  displayName?: string;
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

/** Allinea al server: niente token “finto” che fa passare richieste come autenticate. */
function normalizeClientAccessToken(
  t: string | null | undefined,
): string | undefined {
  if (t == null || typeof t !== "string") return undefined;
  const s = t.trim();
  if (!s || s === "undefined" || s === "null") return undefined;
  return s;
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
        priority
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

/** Se il testo contiene ancora una riga tipo «Carta estratta: …», la mette prima del resto (sotto la didascalia UI). */
function reorderContentWithCardLineFirst(content: string): string {
  const lines = content.split("\n");
  const idx = lines.findIndex((l) => {
    const t = l.trim();
    return (
      /^\d*\.\s*\*?\*?Carta estratta\*?\*?\s*:/i.test(t) ||
      /^\d*\.\s*Carta estratta\s*:/i.test(t) ||
      /^\*?\*?Carta estratta\*?\*?\s*:/i.test(t) ||
      /^Carta estratta\s*:/i.test(t) ||
      /^\d*\.\s*\*?\*?Extracted card\*?\*?\s*:/i.test(t) ||
      /^\*?\*?Extracted card\*?\*?\s*:/i.test(t) ||
      /^Extracted card\s*:/i.test(t) ||
      /^\d*\.\s*\*?\*?Carta extra[ií]da\*?\*?\s*:/i.test(t)
    );
  });
  if (idx === -1) return content;
  const extractLine = lines[idx].trim();
  const before = lines.slice(0, idx).join("\n").trim();
  const after = lines.slice(idx + 1).join("\n").trim();
  return [extractLine, before, after].filter(Boolean).join("\n\n");
}

function ChatAiMessageRow({
  content,
  cards,
  locale,
}: {
  content: string;
  cards?: TarotCardInMessage[];
  locale: AppLocale;
}) {
  const hasCards = (cards?.length ?? 0) > 0;
  const body = hasCards ? reorderContentWithCardLineFirst(content) : content;
  const cardCaption =
    hasCards && cards?.length
      ? formatCardDrawnCaption(
          locale,
          cards.map((c) => c.displayName ?? c.name),
        )
      : "";
  return (
    <div className="mr-8 flex items-start justify-start gap-2.5">
      <AiAvatar />
      <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
        {hasCards && (
          <>
            {cardCaption ? (
              <p className="mb-2 text-center text-[15px] font-medium text-neutral-200">
                {cardCaption}
              </p>
            ) : null}
            <div className="mb-2.5 flex w-full flex-wrap justify-center gap-2">
              {(cards ?? []).map((card, index) => (
                <img
                  key={index}
                  src={card.image}
                  alt={card.displayName ?? card.name}
                  className="max-w-[min(100%,200px)] rounded-lg object-cover"
                  style={{ width: "120px" }}
                />
              ))}
            </div>
          </>
        )}
        <p className="mx-auto max-w-[520px] whitespace-pre-line text-[15px] leading-relaxed tracking-[0.01em]">
          {body}
        </p>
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

/** Snapshot messaggi prima del redirect al paywall → ripristino con «Indietro» da /paywall. */
const CHAT_PAYWALL_RESTORE_KEY = "norya_chat_paywall_restore_v1";

/** Redirect a /paywall: breve pausa per leggere il messaggio ponte (`paywallInline`). */
const PAYWALL_REDIRECT_MIN_MS = 1800;
const PAYWALL_REDIRECT_WORD_MS = 140;
const PAYWALL_REDIRECT_MAX_MS = 8000;

function computePaywallRedirectDelayMs(bridgeText: string): number {
  const words = bridgeText.trim().split(/\s+/).filter(Boolean).length;
  const withReading = PAYWALL_REDIRECT_MIN_MS + words * PAYWALL_REDIRECT_WORD_MS;
  return Math.min(
    PAYWALL_REDIRECT_MAX_MS,
    Math.max(PAYWALL_REDIRECT_MIN_MS, withReading),
  );
}

/** Una sola richiesta “cambiare lingua?” per sessione scheda (evita ripetizioni su frasi ambigue). */
const CHAT_LANGUAGE_PROMPT_ONCE_KEY = "norya_chat_language_prompt_shown_v1";

/** Scelta lingua in chat: 3 righe × 2 colonne; etichette in italiano. */
const LANGUAGE_CHOICE_ORDER: AppLocale[] = [
  "it",
  "es",
  "en",
  "pt",
  "fr",
  "de",
];

const LANGUAGE_CHOICE_LABELS: Record<AppLocale, string> = {
  it: "Italiano",
  es: "Spagnolo",
  en: "Inglese",
  pt: "Portoghese",
  fr: "Francese",
  de: "Tedesco",
};

export default function ChatPage() {
  const { locale, localeReady, setLocale } = useLocale();
  const [userName, setUserName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "ai",
      content: tChat(FALLBACK_LOCALE, "introWelcome"),
    },
  ]);
  /** Ultimo thread renderizzato (evita closure stale in `applyChatLocale` con messaggio in coda). */
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [nameStepBusy, setNameStepBusy] = useState(false);
  /** Benvenuto prima del nome: generato dall’IA; fallback da dizionario se errore. */
  const [introWelcomeText, setIntroWelcomeText] = useState<string | null>(null);
  const [introWelcomePending, setIntroWelcomePending] = useState(true);
  const introWelcomeTextRef = useRef<string | null>(null);
  /** Nome da sessione / primo messaggio (avatar, saluto); separato dal nome salvato in onboarding. */
  const [chatDisplayName, setChatDisplayName] = useState("");
  /** Per iniziali avatar se non c’è ancora un nome “di chat”. */
  const [avatarFallbackName, setAvatarFallbackName] = useState("");
  const [userImageUrlFromAuth] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [showTyping, setShowTyping] = useState(false);
  /** Messaggio lungo “analizziamo con le carte” solo se questo turno prevede un tiro (loggato). */
  const [typingWithCardProse, setTypingWithCardProse] = useState(false);
  /**
   * Lingua per barra in basso, login soft e testo “analizzando”: allineata a `locale` (nessun cambio
   * automatico da detection; l’utente conferma prima con `suggestedLocale`).
   */
  const [chromeLocale, setChromeLocale] = useState<AppLocale | null>(null);
  const [suggestedLocale, setSuggestedLocale] = useState<AppLocale | null>(null);
  /**
   * True se l’utente ha chiuso il dialog lingua prima che arrivasse la risposta /api/chat
   * (nessun payload nel ref): al completamento fetch va fatto append diretto.
   */
  const languageChoiceDismissedEarlyRef = useRef(false);
  /** Traduzione messaggi dopo scelta lingua nel popup. */
  const [translatingChat, setTranslatingChat] = useState(false);
  const uiLocale = chromeLocale ?? locale;
  const chatSyncRef = useRef<ChatSyncPayload | null>(null);
  /** Risposta /api/chat pronta ma non mostrata finché non si sceglie lingua (pendingLanguageChoice). */
  const pendingAssistantAfterLanguageChoiceRef = useRef<{
    reply: string;
    cards?: TarotCardInMessage[];
  } | null>(null);
  const lastMessageRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesContentRef = useRef<HTMLDivElement | null>(null);
  /** Ancora in fondo al thread: scrollIntoView più stabile di scrollHeight dopo reflow testo. */
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const resizeScrollRafRef = useRef<number | null>(null);
  const paywallRedirectScheduledRef = useRef(false);
  const firstUserMessageRef = useRef(true);
  /**
   * Blocco input solo dopo che è stato aggiunto il messaggio ponte `paywallInline`
   * (es. «Sento che siamo arrivati…») in risposta `PAYWALL`, subito prima del redirect
   * a /paywall. Non usare `nextMessagePaywall` qui: l’utente deve poter inviare il
   * messaggio che scatta davvero il paywall.
   */
  const [paywallInputLocked, setPaywallInputLocked] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [showSoftLogin, setShowSoftLogin] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  /** Ospite: mostra nome nel welcome/avatar solo se confermato in questa sessione (non solo da localStorage). */
  const [guestWelcomeOk, setGuestWelcomeOk] = useState(false);
  /** Evita di riaprire login soft subito dopo restore post-OAuth (prima che isLogged sia true). */
  const [chatRestoredFromOAuth, setChatRestoredFromOAuth] = useState(false);

  useEffect(() => {
    introWelcomeTextRef.current = introWelcomeText;
  }, [introWelcomeText]);

  /** Messaggio di benvenuto (chiedere il nome) generato dall’IA quando l’utente non ha ancora confermato il nome. */
  useEffect(() => {
    if (userName !== null || !localeReady) return;
    let cancelled = false;
    setIntroWelcomePending(true);
    void fetch("/api/chat/intro-welcome", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale,
        browserLanguage:
          typeof navigator !== "undefined" ? navigator.language : undefined,
      }),
    })
      .then(async (res) => {
        const data = (await res.json()) as { reply?: string };
        if (cancelled) return;
        const t = typeof data.reply === "string" ? data.reply.trim() : "";
        if (t.length >= 24 && introWelcomeReplyMatchesLocale(t, locale)) {
          setIntroWelcomeText(t);
        } else {
          setIntroWelcomeText(null);
        }
      })
      .catch(() => {
        if (!cancelled) setIntroWelcomeText(null);
      })
      .finally(() => {
        if (!cancelled) setIntroWelcomePending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, localeReady, userName]);

  /** Allinea il bubble welcome a `locale` (browser/storage) e al testo IA appena disponibile. */
  useLayoutEffect(() => {
    if (userName !== null) return;
    setMessages((prev) => {
      if (prev.length !== 1 || prev[0]?.id !== "welcome") return prev;
      return [
        {
          ...prev[0],
          content: introWelcomeText ?? tChat(locale, "introWelcome"),
        },
      ];
    });
  }, [locale, introWelcomeText, userName]);

  /**
   * Stato iniziale `messages` usa il fallback EN; dopo `localeReady` allinea il bubble welcome
   * se l’utente ha già nome salvato (schermata chat principale senza passare dal name step).
   */
  useEffect(() => {
    if (!localeReady || userName === null) return;
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === "welcome");
      if (idx === -1) return prev;
      const cur = prev[idx]!.content;
      if (cur === tChat(FALLBACK_LOCALE, "introWelcome") && locale !== FALLBACK_LOCALE) {
        const next = [...prev];
        next[idx] = { ...next[idx]!, content: tChat(locale, "introWelcome") };
        return next;
      }
      return prev;
    });
  }, [locale, localeReady, userName]);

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

  useEffect(() => {
    captureAcquisitionFromSearch();
  }, []);

  /** Ritorno da Stripe checkout: traccia acquisto e pulisce URL. */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const success = params.get("success");
    const plan = params.get("plan");
    if (success === "true" && plan) {
      trackPurchase({ plan });
      window.history.replaceState({}, document.title, "/chat");
    }
  }, []);

  /** Dopo redirect Google o ritorno da /paywall: ripristina i messaggi (sessionStorage). OAuth ha priorità. */
  useEffect(() => {
    function parseStoredMessages(raw: string): ChatMessage[] | null {
      try {
        const parsed = JSON.parse(raw) as { messages?: unknown };
        const arr = parsed?.messages;
        if (!Array.isArray(arr) || arr.length === 0) return null;
        const cleaned: ChatMessage[] = arr.filter(
          (m): m is ChatMessage =>
            !!m &&
            typeof m === "object" &&
            typeof (m as ChatMessage).id === "string" &&
            typeof (m as ChatMessage).role === "string" &&
            typeof (m as ChatMessage).content === "string",
        );
        return cleaned.length > 0 ? cleaned : null;
      } catch {
        return null;
      }
    }
    try {
      const oauthRaw = sessionStorage.getItem(CHAT_OAUTH_RESTORE_KEY);
      if (oauthRaw) {
        const cleaned = parseStoredMessages(oauthRaw);
        if (!cleaned) {
          sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
          return;
        }
        setMessages(cleaned);
        setShowSoftLogin(false);
        setChatRestoredFromOAuth(true);
        sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
        return;
      }
      const paywallRaw = sessionStorage.getItem(CHAT_PAYWALL_RESTORE_KEY);
      if (!paywallRaw) return;
      const cleaned = parseStoredMessages(paywallRaw);
      sessionStorage.removeItem(CHAT_PAYWALL_RESTORE_KEY);
      if (!cleaned) return;
      setMessages(cleaned);
      /** Chi arriva al paywall è già autenticato: evita flash del blocco login soft prima che `getUser` risolva. */
      setShowSoftLogin(false);
    } catch {
      try {
        sessionStorage.removeItem(CHAT_OAUTH_RESTORE_KEY);
        sessionStorage.removeItem(CHAT_PAYWALL_RESTORE_KEY);
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (isLogged) setChatRestoredFromOAuth(false);
  }, [isLogged]);

  /** Login soft solo per ospiti: se la sessione è valida non mostrarlo mai (fix ritorno paywall / race getUser). */
  useEffect(() => {
    if (isLogged) setShowSoftLogin(false);
  }, [isLogged]);

  /** Blocca scroll durante popup lingua o traduzione thread. */
  useEffect(() => {
    if (!suggestedLocale && !translatingChat) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [suggestedLocale, translatingChat]);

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
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        try {
          sessionStorage.removeItem(CHAT_DRAW_SESSION_STORAGE_KEY);
          sessionStorage.removeItem(CHAT_LANGUAGE_PROMPT_ONCE_KEY);
        } catch {
          /* ignore */
        }
        chatSyncRef.current = null;
      }
      if (event === "SIGNED_IN" && session) {
        /** Nuovo id a ogni login: allinea il DB (`chat_draw_session_id`) così il primo messaggio post-login forza sempre un tiro. */
        try {
          sessionStorage.setItem(
            CHAT_DRAW_SESSION_STORAGE_KEY,
            crypto.randomUUID(),
          );
        } catch {
          /* ignore */
        }
        chatSyncRef.current = null;
      }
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
    if (!isLogged) setPaywallInputLocked(false);
  }, [isLogged]);

  /** Allinea subito `chatSyncRef` al DB quando la sessione è pronta (meno attesa al primo invio). */
  useEffect(() => {
    if (!isLogged) return;
    let cancelled = false;
    void (async () => {
      const session = (await supabase.auth.getSession()).data.session;
      const token = normalizeClientAccessToken(session?.access_token);
      if (!token || cancelled) return;
      if (chatSyncRef.current != null) return;
      try {
        const res = await fetch("/api/chat/sync", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { chatSync?: ChatSyncPayload };
        if (data.chatSync && !cancelled) {
          chatSyncRef.current = data.chatSync;
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLogged]);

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

  /** Ospite non loggato: mostra il blocco login soft solo dopo che l’IA ha risposto (ultimo messaggio = assistant), così non compare sopra la risposta in arrivo. */
  useEffect(() => {
    if (isLogged || showSoftLogin || chatRestoredFromOAuth) return;
    const last = messages[messages.length - 1];
    const userMsgCount = messages.filter((m) => m.role === "user").length;
    if (userMsgCount >= 5 && last?.role === "ai") {
      setShowSoftLogin(true);
    }
  }, [messages, showSoftLogin, isLogged, chatRestoredFromOAuth]);

  const softLoginMessage = useMemo(() => {
    if (!showSoftLogin) return "";
    return pickSoftLoginCopy(uiLocale);
  }, [showSoftLogin, uiLocale]);

  /** Primo nome al primo contatto: inviato a /api/chat per evitare che il modello lo usi come terza persona. */
  const clientFirstNameForApi = useMemo(() => {
    const raw = userName?.trim();
    const fromStored = () => {
      try {
        return localStorage.getItem("user_name")?.trim() ?? "";
      } catch {
        return "";
      }
    };
    const s = raw || fromStored();
    if (!s) return "";
    const first = s.split(/\s+/)[0]?.trim() ?? s;
    return first.length <= 48 ? first : first.slice(0, 48);
  }, [userName]);

  const handlePaywallRedirect = useCallback((bridgeText?: string) => {
    if (paywallRedirectScheduledRef.current) return;
    paywallRedirectScheduledRef.current = true;
    const delayMs = computePaywallRedirectDelayMs(bridgeText ?? "");
    setTimeout(() => {
      window.location.href = "/paywall";
    }, delayMs);
  }, []);

  function applyChatLocale(next: AppLocale) {
    const prevLocale = locale;
    setLocale(next);
    setChromeLocale(null);
    setSuggestedLocale(null);

    const pending = pendingAssistantAfterLanguageChoiceRef.current;
    pendingAssistantAfterLanguageChoiceRef.current = null;
    if (!pending) {
      languageChoiceDismissedEarlyRef.current = true;
    }

    const pendingMsg: ChatMessage | null = pending
      ? {
          id: newId(),
          role: "ai",
          content: pending.reply,
          ...(pending.cards && pending.cards.length > 0
            ? { cards: pending.cards }
            : {}),
        }
      : null;

    if (pendingMsg) {
      setMessages((prev) => [...prev, pendingMsg]);
    }

    if (prevLocale === next) {
      return;
    }

    const baseForItems = pendingMsg
      ? [...messagesRef.current, pendingMsg]
      : messagesRef.current;
    const items = baseForItems
      .filter((m) => m.content.trim())
      .map((m) => ({ id: m.id, content: m.content }));
    if (items.length === 0) return;
    setTranslatingChat(true);
    void (async () => {
      try {
        const res = await fetch("/api/chat/translate-messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items,
            targetLocale: next,
            sourceLocale: prevLocale,
          }),
        });
        if (!res.ok) {
          console.error("[chat] translate-messages", res.status);
          return;
        }
        const data = (await res.json()) as {
          translations?: { id: string; content: string }[];
        };
        const list = data.translations ?? [];
        const map = new Map(list.map((t) => [t.id, t.content]));
        setMessages((prev) =>
          prev.map((m) => {
            const t = map.get(m.id);
            return t ? { ...m, content: t } : m;
          }),
        );
      } catch (e) {
        console.error("[chat] translate-messages", e);
      } finally {
        setTranslatingChat(false);
      }
    })();
  }

  function rejectLanguageSwitch() {
    const pending = pendingAssistantAfterLanguageChoiceRef.current;
    pendingAssistantAfterLanguageChoiceRef.current = null;
    setSuggestedLocale(null);
    if (!pending) {
      languageChoiceDismissedEarlyRef.current = true;
    }
    if (pending) {
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "ai",
          content: pending.reply,
          ...(pending.cards && pending.cards.length > 0
            ? { cards: pending.cards }
            : {}),
        },
      ]);
    }
  }

  async function sendMessage(message: string, force = false) {
    if (!message.trim()) return;
    if (!isReady) return;
    const text = message.trim();
    if (!text || (busy && !force)) return;
    /** Non accetta nuovi messaggi finché non si sceglie lingua o finisce la traduzione. */
    if (suggestedLocale != null || translatingChat) return;
    if (paywallInputLocked) return;
    languageChoiceDismissedEarlyRef.current = false;
    setMessages((prev) => [
      ...prev,
      { id: newId(), role: "user" as const, content: text },
    ]);

    /** Lingua per l'API: stesso turno del messaggio (evita race con setState React). */
    const detectedLocale = detectLocaleFromUserText(text);
    let languagePromptAlreadyShownThisSession = false;
    try {
      languagePromptAlreadyShownThisSession =
        sessionStorage.getItem(CHAT_LANGUAGE_PROMPT_ONCE_KEY) === "1";
    } catch {
      /* ignore */
    }
    const pendingLanguageChoice =
      detectedLocale != null &&
      detectedLocale !== locale &&
      !languagePromptAlreadyShownThisSession;
    if (pendingLanguageChoice) {
      try {
        sessionStorage.setItem(CHAT_LANGUAGE_PROMPT_ONCE_KEY, "1");
      } catch {
        /* ignore */
      }
      setSuggestedLocale(detectedLocale);
    }
    /**
     * La lingua della risposta API segue sempre la lingua UI (`locale`).
     * La detection serve solo al popup “vuoi cambiare lingua?”; usarla qui come `apiLocale`
     * faceva rispondere in PT/ES su falsi positivi (es. «mi sento depressa» → portoghese)
     * anche dopo aver confermato l’italiano.
     */
    const apiLocale = locale;
    /** Barra + login soft: lingua UI (`locale`), non la lingua rilevata nel messaggio. */
    setChromeLocale(locale);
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
      const firstNameForAck =
        text.split(/\s+/)[0]?.trim() || text.trim();
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "ai" as const,
          content: formatChatFirstNameAck(apiLocale, firstNameForAck),
        },
      ]);
    }

    setIsTyping(true);

    try {
      let session = (await supabase.auth.getSession()).data.session;
      let token = normalizeClientAccessToken(session?.access_token);
      if (!token) {
        await new Promise((r) => setTimeout(r, 400));
        session = (await supabase.auth.getSession()).data.session;
        token = normalizeClientAccessToken(session?.access_token);
      }
      if (!token) {
        console.log("Guest mode");
      }

      const { data: sessionData } = await supabase.auth.getSession();
      token = normalizeClientAccessToken(sessionData.session?.access_token);
      const hadAuth = Boolean(token);

      /**
       * Dopo login / reload `chatSyncRef` è vuoto fino al primo POST: il client assumeva
       * cardsShown=0 e mostrava “tiro carta” mentre il DB aveva già `cards_shown` > 0.
       */
      if (token && chatSyncRef.current == null) {
        try {
          const syncRes = await fetch("/api/chat/sync", {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (syncRes.ok) {
            const syncData = (await syncRes.json()) as {
              chatSync?: ChatSyncPayload;
            };
            if (syncData.chatSync) {
              chatSyncRef.current = syncData.chatSync;
            }
          }
        } catch {
          /* ignore */
        }
      }

      const sync = chatSyncRef.current;
      const topic = detectTopic(text);
      const timeframe = detectTimeframe(text);
      const lastAssistantContent =
        [...messages]
          .reverse()
          .find(
            (m) =>
              m.role === "ai" &&
              typeof m.content === "string" &&
              m.content.trim().length > 0,
          )?.content ?? null;
      const drawSessionId = getChatDrawSessionIdForApi();
      const forceFirstMessageInNewSession =
        Boolean(token && drawSessionId) &&
        (sync?.chatDrawSessionIdFromDb == null ||
          sync.chatDrawSessionIdFromDb !== drawSessionId);
      if (forceFirstMessageInNewSession) resetSessionCardCount();
      const willDrawCard =
        !!token &&
        computeWillDrawCard({
          isGuest: !token,
          userMessage: text,
          topicRegex: topic,
          topicForSession: topic,
          timeframe,
          prevCount: sync?.cardsShown ?? 0,
          plan: sync?.plan ?? "free",
          funnelAnchorDate: sync?.funnelAnchorDate ?? null,
          visitDayOffset: sync?.visitDayOffset ?? 0,
          lastTopic: sync?.lastTopic ?? null,
          lastTimeframe: sync?.lastTimeframe ?? null,
          assistantCountBefore: sync?.assistantCount ?? 0,
          historyLen: sync?.historyLen ?? 0,
          lastAssistantContent,
          forceFirstMessageInNewSession,
          userMessagesSinceLastCard: sync?.userMessagesSinceLastCard ?? 0,
          cardsDrawnTodayUtc: sync?.cardsDrawnTodayUtc ?? 0,
        });
      setTypingWithCardProse(willDrawCard);
      setShowTyping(true);

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({
          message: text,
          locale: apiLocale,
          ...getStoredAcquisitionForApi(),
          ...(clientFirstNameForApi
            ? { userFirstName: clientFirstNameForApi }
            : {}),
          ...(token && drawSessionId ? { chatSessionId: drawSessionId } : {}),
          sessionCardCount: getSessionCardCount(),
        }),
      });

      console.log("[chat] /api/chat response status", res.status);

      let data = {} as {
        type?: string;
        reply?: string;
        error?: string;
        cards?: TarotCardInMessage[];
        chatSync?: ChatSyncPayload;
        preCardMessage?: string;
      };
      try {
        data = (await res.json()) as {
          type?: string;
          reply?: string;
          error?: string;
          cards?: TarotCardInMessage[];
          chatSync?: ChatSyncPayload;
          preCardMessage?: string;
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
        languageChoiceDismissedEarlyRef.current = false;

        const paywallBridgeText = tChat(apiLocale, "paywallInline");

        /** Prima il messaggio ponte («Sento che…» / `paywallInline`), poi blocco input e redirect. */
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (
            last?.role === "ai" &&
            last.content.trim() === paywallBridgeText.trim()
          ) {
            try {
              sessionStorage.setItem(
                CHAT_PAYWALL_RESTORE_KEY,
                JSON.stringify({ messages: prev }),
              );
            } catch {
              /* ignore */
            }
            return prev;
          }
          const next: ChatMessage[] = [
            ...prev,
            {
              id: newId(),
              role: "ai",
              content: paywallBridgeText,
            },
          ];
          try {
            sessionStorage.setItem(
              CHAT_PAYWALL_RESTORE_KEY,
              JSON.stringify({ messages: next }),
            );
          } catch {
            // ignore
          }
          return next;
        });

        setPaywallInputLocked(true);
        handlePaywallRedirect(paywallBridgeText);
        return;
      }

      if (data.type !== "MESSAGE" || !data.reply?.trim()) {
        throw new Error("Invalid response");
      }

      if (data.chatSync) {
        chatSyncRef.current = data.chatSync;
      }

      if (pendingLanguageChoice) {
        const pendingPayload = {
          reply: data.reply!.trim(),
          ...(hadAuth && data.cards && data.cards.length > 0
            ? { cards: data.cards }
            : {}),
        };
        if (languageChoiceDismissedEarlyRef.current) {
          languageChoiceDismissedEarlyRef.current = false;
          setMessages((prev) => [
            ...prev,
            {
              id: newId(),
              role: "ai",
              content: pendingPayload.reply,
              ...(pendingPayload.cards && pendingPayload.cards.length > 0
                ? { cards: pendingPayload.cards }
                : {}),
            },
          ]);
        } else {
          pendingAssistantAfterLanguageChoiceRef.current = pendingPayload;
        }
      } else {
        const hasCards = hadAuth && data.cards && data.cards.length > 0;
        if (hasCards) incrementSessionCardCount();
        setMessages((prev) => {
          const next = [...prev];
          if (data.preCardMessage) {
            next.push({ id: newId(), role: "ai", content: data.preCardMessage });
          }
          next.push({
            id: newId(),
            role: "ai",
            content: data.reply!.trim(),
            ...(hasCards ? { cards: data.cards } : {}),
          });
          return next;
        });
      }
    } catch (e) {
      console.error("[chat] /api/chat request error", e);
      languageChoiceDismissedEarlyRef.current = false;
      pendingAssistantAfterLanguageChoiceRef.current = null;
      setSuggestedLocale(null);
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "ai",
          content: tChat(apiLocale, "errorGeneric"),
        },
      ]);
    } finally {
      setTimeout(() => {
        setShowTyping(false);
        setIsTyping(false);
        setTypingWithCardProse(false);
      }, 150);
      setBusy(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    if (suggestedLocale != null || translatingChat) return;
    if (paywallInputLocked) return;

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
    const welcomeContent =
      introWelcomeTextRef.current ?? tChat(locale, "introWelcome");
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
      const normalized = reply ? normalizePostNameAckReply(reply) : "";
      const useModel =
        normalized.length >= POST_NAME_ACK_MIN_REPLY_CHARS &&
        postNameAckContainsFirstName(normalized, firstName) &&
        !postNameAckMisusesClientNameAsThirdParty(normalized, firstName);
      ackText = useModel
        ? normalized
        : pickPostNameFallback(locale, firstName);
    } catch {
      ackText = pickPostNameFallback(locale, firstName);
    } finally {
      setNameStepBusy(false);
    }
    setMessages((prev) => {
      const withWelcome = prev.map((m) =>
        m.id === "welcome" ? { ...m, content: welcomeContent } : m,
      );
      return [
        ...withWelcome,
        { id: newId(), role: "user", content: v },
        { id: newId(), role: "ai", content: ackText },
      ];
    });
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
                  {introWelcomePending ? (
                    <span className="text-neutral-400">…</span>
                  ) : (
                    introWelcomeText ?? tChat(locale, "introWelcome")
                  )}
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
      {translatingChat ? (
        <div
          className="fixed inset-0 z-[35] flex items-center justify-center bg-black/45 px-4 backdrop-blur-sm"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <p className="rounded-xl bg-neutral-900/95 px-5 py-3 text-sm text-neutral-100 ring-1 ring-white/15">
            Traduzione in corso…
          </p>
        </div>
      ) : null}
      {suggestedLocale ? (
        <>
          <div
            className="fixed inset-0 z-[25] bg-black/50 backdrop-blur-[2px]"
            aria-hidden
          />
          <div
            className="fixed inset-x-0 top-[min(5rem,12vh)] z-30 flex justify-center px-4 pb-2 pointer-events-none sm:top-[min(6rem,14vh)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="language-suggest-title"
          >
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/15 bg-neutral-900/95 px-4 py-4 text-center shadow-lg shadow-black/40 ring-1 ring-white/10 backdrop-blur-sm">
            <p
              id="language-suggest-title"
              className="mb-3 text-sm leading-snug text-neutral-100"
            >
              Sembra che tu stia scrivendo in un&apos;altra lingua. Vuoi
              cambiare lingua?
            </p>
            <div className="mx-auto grid max-w-sm grid-cols-2 gap-2">
              {LANGUAGE_CHOICE_ORDER.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => applyChatLocale(loc)}
                  className={`rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    suggestedLocale === loc
                      ? "bg-white text-neutral-950 ring-2 ring-white/80"
                      : "bg-white/10 text-neutral-100 ring-1 ring-white/15 hover:bg-white/15"
                  }`}
                >
                  {LANGUAGE_CHOICE_LABELS[loc]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={rejectLanguageSwitch}
              className="mt-3 text-xs text-neutral-400 underline-offset-2 hover:text-neutral-300 hover:underline"
            >
              Annulla
            </button>
          </div>
        </div>
        </>
      ) : null}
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
                    <ChatAiMessageRow
                      content={m.content}
                      cards={m.cards}
                      locale={locale}
                    />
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
                      {tChat(uiLocale, "softLoginGoogle")}
                    </button>
                    <button
                      type="button"
                      onClick={() => console.log("login clicked")}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      {tChat(uiLocale, "softLoginFacebook")}
                    </button>
                    <button
                      type="button"
                      onClick={() => console.log("login clicked")}
                      className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
                    >
                      {tChat(uiLocale, "softLoginEmail")}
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
                <div className="mr-8 flex items-start justify-start gap-2.5">
                  <AiAvatar />
                  <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
                    <p className="mx-auto flex max-w-[520px] flex-wrap items-baseline gap-x-1 text-[15px] leading-relaxed tracking-[0.01em]">
                      {typingWithCardProse ? (
                        <>
                          <span>{tChat(uiLocale, "chatAnalyzingWithCards")}</span>
                          <span
                            className="inline-flex translate-y-px gap-0.5 pl-0.5"
                            aria-hidden
                          >
                            {[0, 1, 2, 3, 4].map((i) => (
                              <span
                                key={i}
                                className="chat-analyzing-dot h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-400"
                                style={{ animationDelay: `${i * 0.2}s` }}
                              />
                            ))}
                          </span>
                        </>
                      ) : (
                        <span
                          className="inline-flex min-h-[1.25rem] items-center gap-0.5"
                          aria-hidden
                        >
                          {[0, 1, 2, 3, 4].map((i) => (
                            <span
                              key={i}
                              className="chat-analyzing-dot h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-400"
                              style={{ animationDelay: `${i * 0.2}s` }}
                            />
                          ))}
                        </span>
                      )}
                    </p>
                  </div>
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
              placeholder={tChat(uiLocale, "inputPlaceholder")}
              autoComplete="off"
              disabled={
                busy ||
                !isReady ||
                suggestedLocale != null ||
                translatingChat ||
                paywallInputLocked
              }
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={
                busy ||
                !isReady ||
                suggestedLocale != null ||
                translatingChat ||
                paywallInputLocked
              }
              className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 disabled:opacity-50"
            >
              {tChat(uiLocale, "send")}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
