"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useLocale } from "@/contexts/locale-context";
import {
  pickReadingReturnWelcome,
  pickSoftLoginCopy,
  readStoredLocaleSync,
  tChat,
} from "@/lib/i18n/dictionaries";
import { tarotCards, type TarotCard } from "@/lib/tarotCards";
import { NORYA_USER_NAME_KEY } from "@/lib/readingsStorage";
// Local mock history (disabled; Supabase is the source of truth):
// import { appendReading, loadReadings, type StoredReading } from "@/lib/readingsStorage";
import { supabase } from "@/lib/supabase/client";
import { recordUserMessageAndMaybeTriggerBehaviorUpsell } from "@/lib/noryaUsage";
import {
  trackCompleteRegistrationOnce,
  trackPurchase,
} from "@/lib/tracking";

/** Marca visita alla lettura per utenti autenticati (solo client; nessun backend). */
const NORYA_HAS_VISITED_KEY = "norya_has_visited";

const NORYA_RESUME_STATE_KEY = "norya_resume_state";

const NORYA_USER_STYLE_KEY = "NORYA_USER_STYLE";

const STYLE_EMOTIONAL_HINTS = [
  "siento",
  "emociones",
  "triste",
  "confundido",
  "me duele",
  "no sé qué hacer",
] as const;

const STYLE_DIRECT_HINTS = [
  "dime",
  "explica",
  "qué significa",
  "claro",
  "directo",
] as const;

function normalizeStyleText(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function updateNoryaUserStyleFromMessage(text: string) {
  const t = normalizeStyleText(text);
  let detected: "emotional" | "direct" | "balanced" = "balanced";
  if (
    STYLE_EMOTIONAL_HINTS.some((w) => t.includes(normalizeStyleText(w)))
  ) {
    detected = "emotional";
  } else if (
    STYLE_DIRECT_HINTS.some((w) => t.includes(normalizeStyleText(w)))
  ) {
    detected = "direct";
  }
  try {
    localStorage.setItem(NORYA_USER_STYLE_KEY, detected);
  } catch {
    /* private mode */
  }
}

function getStoredUserStyle(): string {
  try {
    return localStorage.getItem(NORYA_USER_STYLE_KEY) || "balanced";
  } catch {
    return "balanced";
  }
}

async function saveReadingToSupabase(params: {
  question: string;
  card: string;
  answer: string;
}): Promise<void> {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return;

    const { error: insertError } = await supabase.from("readings").insert({
      user_id: user.id,
      question: params.question,
      card: params.card,
      answer: params.answer,
    });
    if (insertError) throw insertError;
  } catch (error) {
    console.error("Error saving reading:", error);
  }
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

/** Solo el primer token del nombre (p. ej. "Simone De Rosa" → "Simone") para el saludo. */
function firstNameFromDisplayName(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) return trimmed;
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

/** Últimas cartas sacadas en la sesión (por id); evita repetición inmediata. */
const MAX_RECENT_DRAWN_CARDS = 5;

/** Mensajes en after_onboarding (con carta): 6 = aviso; desde 7 = paywall. */
const FREE_AFTER_ONBOARDING_MESSAGE_THRESHOLD = 7;

/** Upsell suave in-chat cuando noryaUsage marca engagement (no bloquea el flujo). */
const UPSELL_MESSAGES = [
  "Siento que estás entrando en algo más profundo… pero hay partes que aún no se muestran completamente así",
  "Hay algo más aquí… como si una parte de esto aún permaneciera oculta",
  "Con lo que estamos viendo ahora… solo estás tocando una parte de lo que realmente hay",
  "Siento que hay algo dentro de esto que aún no ha sido comprendido del todo… y no se puede ver con una sola mirada",
  "Hay una profundidad en esto que no se revela completamente así… como si necesitara más de una mirada para mostrarse",
] as const;

const NAME_QUESTIONS = [
  "Antes de entrar en esto… ¿cómo quieres que te llame?",
  "Para poder acompañarte mejor… ¿con qué nombre quieres que te nombre?",
  "Antes de comenzar… dime, ¿qué nombre sientes como tuyo aquí?",
  "¿Cómo te gustaría que me dirija a ti en este espacio?",
] as const;

const NAME_CONFIRMATIONS = [
  "Me alegra que estés aquí, {{name}}… ¿es así como quieres que te llame?",
  "Te siento presente, {{name}}… dime, ¿este es el nombre con el que quieres que te acompañe?",
  "Hay algo en tu energía, {{name}}… ¿quieres que te llame así?",
  "Antes de seguir… {{name}}, ¿es este el nombre que sientes como tuyo aquí?",
] as const;

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

/** Elige al azar entre cartas que no estén en la memoria reciente; si no queda ninguna, usa el mazo completo. */
function pickRandomCardAvoidingRecent(
  recentlyDrawnCardIds: readonly string[],
): TarotCard {
  const excluded = new Set(recentlyDrawnCardIds);
  const pool = tarotCards.filter((c) => !excluded.has(c.id));
  const source = pool.length > 0 ? pool : tarotCards;
  return pickRandom(source);
}

// const PREVIOUS_READINGS_SCROLL_DELAY_MS = 300; // was for local past-readings accordion

type ReadingApiCard = { name: string; position?: string };

type SupabaseReadingRow = {
  id?: string;
  user_id?: string;
  question?: string | null;
  card?: string | null;
  answer?: string | null;
  created_at?: string | null;
};

type MessageCardImage = { src: string; alt: string; position?: string };

function cardImagesFromApiCards(apiCards: ReadingApiCard[]): MessageCardImage[] {
  return apiCards.map((c) => {
    const meta = tarotCards.find((t) => t.displayName === c.name);
    return {
      src: meta?.imageSrc ?? "/cards/Moon.jpg",
      alt: c.name,
      position: c.position,
    };
  });
}

/** Rejilla de cartas (solo lecturas guardadas en modal). */
function MessageCardImagesGrid({
  images,
  emphasizedRevealIndex,
}: {
  images: MessageCardImage[];
  emphasizedRevealIndex?: number | null;
}) {
  return (
    <div className="mt-3 flex w-full flex-wrap justify-center gap-3">
      {images.map((img, idx) => {
        const showRevealEmphasis =
          emphasizedRevealIndex !== null &&
          emphasizedRevealIndex !== undefined &&
          idx === emphasizedRevealIndex;
        return (
          <div
            key={`${img.src}-${idx}`}
            className="flex max-w-[33%] min-w-[96px] flex-1 flex-col items-center gap-1"
          >
            {img.position ? (
              <span className="text-center text-[10px] font-medium uppercase tracking-wide text-neutral-500">
                {img.position}
              </span>
            ) : null}
            <div
              className={`card-reveal-frame relative w-full overflow-hidden rounded-xl bg-neutral-900/80 ring-1 ring-white/10 ${
                showRevealEmphasis ? "card-reveal-frame--emphasis" : ""
              }`}
            >
              <Image
                src={img.src}
                alt={img.alt}
                width={220}
                height={352}
                className="mx-auto h-auto w-full object-cover"
                sizes="120px"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Pausa aleatoria antes de mostrar la respuesta del modelo (~400–800 ms). */
function naturalReplyPauseMs(): number {
  return 400 + Math.random() * 400;
}

/** Reconocimiento emocional tras la pregunta del usuario. */
const EMOTIONAL_ACK_VARIATIONS = [
  "Entiendo... quédate un momento con esta pregunta.",
  "Siento el peso de lo que acabas de compartir. Respira; no hay prisa.",
  "Gracias por confiarla al silencio de las cartas. Escucho lo que traes.",
  "Tu pregunta ya está aquí, entre nosotras. Dame un instante para acogerla.",
  "Hay preguntas que piden calma antes que respuesta. Permanece un poco con la tuya.",
] as const;

/** Invitación a centrarse antes de la lectura. */
const FOCUS_INVITATION_VARIATIONS = [
  "Respira con calma y piensa intensamente en lo que deseas comprender.\nEmpecemos a ver qué quieren mostrarte las cartas.",
  "Cierra un momento los ojos si te ayuda. Luego, deja que la intención se aclare sola.\nAbrimos el camino hacia lo que las cartas quieren mostrarte.",
  "No fuerces la respuesta: solo sostén la pregunta con suavidad.\nVeamos qué imagen eligen las cartas para ti.",
  "Inhala despacio. Lo que buscas comprender ya está en marcha.\nSigamos hasta la primera señal que quieran darte.",
  "Afloja los hombros. La lectura empieza cuando tú das espacio.\nVamos a ver qué revelan las cartas.",
] as const;

/** Texto de revelación según el nombre en español de la carta elegida. */
function cardRevealVariationsFor(displayName: string): readonly string[] {
  return [
    `La primera carta que ha aparecido es ${displayName}.`,
    `Lo primero que se ha mostrado es ${displayName}.`,
    `La carta que se ha revelado al inicio es ${displayName}.`,
    `${displayName} es la primera imagen que ha emergido.`,
    `Ha salido primero ${displayName}, en el centro de la tirada.`,
  ];
}

/** Puente suave antes de la interpretación. */
const SOFT_BRIDGE_VARIATIONS = [
  "Y su presencia puede ser reveladora...",
  "Lo que viene ahora es una lectura suave de esa imagen...",
  "Antes de las palabras finales, deja que esto resuene un instante...",
  "Si te atienes a lo que sugiere, puede abrirse otro matiz...",
  "Aquí va lo que esta carta susurra, sin prisa...",
] as const;

/** Due ponti testuali tra rivelazione carta e interpretazione (solo testo, senza seconda immagine). */
function pickTwoSoftBridges(): [string, string] {
  const a = pickRandom(SOFT_BRIDGE_VARIATIONS);
  const rest = SOFT_BRIDGE_VARIATIONS.filter((x) => x !== a);
  const b = pickRandom(rest.length > 0 ? rest : SOFT_BRIDGE_VARIATIONS);
  return [a, b];
}

/** Pausa tra il primo e il secondo “ponte” testuale prima dell’interpretazione. */
const PAUSE_BETWEEN_SOFT_BRIDGES_MS = 2000;

/** Palabras señal (español) para puntuar momento emocional fuerte. */
const EMOTIONAL_SIGNAL_WORDS = [
  "duda",
  "confusión",
  "miedo",
  "inquieta",
  "no sé",
  "oculta",
  "engaño",
  "futuro",
  "decisión",
  "me duele",
] as const;

/**
 * Señales de “momento fuerte” (+1 cada una). El código decide si hay nueva carta; la IA solo redacta.
 */
function computeStrongMomentScore(
  userMessage: string,
  messagesSinceLastCardAfterThis: number,
): number {
  let score = 0;
  if (messagesSinceLastCardAfterThis >= 4) score += 1;

  const t = userMessage.toLowerCase();
  if (EMOTIONAL_SIGNAL_WORDS.some((kw) => t.includes(kw))) score += 1;

  if (
    /¿qué\s+significa|¿qué\s+pasará|¿qué\s+no\s+estoy\s+viendo|¿debería/i.test(
      userMessage,
    )
  ) {
    score += 1;
  }

  if (
    /\b(él|ella|ellos|ellas|intención|intenciones|cambio|perspectiva|otra\s+persona|mañana|ayer|pasará|pasado)\b/i.test(
      userMessage,
    )
  ) {
    score += 1;
  }

  return score;
}

function shouldTriggerAdditionalCard(
  score: number,
  messagesSinceLastCardAfterThis: number,
): boolean {
  return (
    (messagesSinceLastCardAfterThis >= 4 && score >= 2) ||
    (messagesSinceLastCardAfterThis >= 6 && score >= 1)
  );
}

/** Visible “Consultando las cartas...”; con `dur3` suma ~4,5–5,5s la fase de consulta. */
const LOADING_MS = 4500;

const TYPING = {
  escribiendo: "Norya está escribiendo...",
  escuchando: "Norya está escuchando la energía de tu pregunta...",
  consultando: "Norya está consultando las cartas...",
  interpretando: "Norya está interpretando lo que aparece...",
} as const;

type Role = "ai" | "user";

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  /** Indicador de escritura (misma burbuja; sin cambio visual por ahora). */
  isTyping?: boolean;
  /** Solo en el mensaje que presenta la primera carta del ritual (“La primera carta…”). */
  cardImageSrc?: string;
  cardImageAlt?: string;
  /** Respuesta principal de la lectura (tipografía ligeramente mayor). */
  isInterpretation?: boolean;
  /** Mensajes de sesiones ya guardadas en historial; se muestran dentro del bloque plegable. */
  isHistory?: boolean;
  /** Upsell por engagement: texto en burbuja; CTA aparte en la UI. */
  behaviorUpsell?: boolean;
};

function newId(): string {
  return crypto.randomUUID();
}

function markMessagesAsHistory<T extends ChatMessage>(msgs: T[]): T[] {
  return msgs.map((m) => ({ ...m, isHistory: true }));
}


/** Iniciales para avatar; sin nombre → "?". */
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
  /** Futuro: URL del proveedor (p. ej. Google). Si falta, iniciales. */
  imageUrl?: string | null;
  /** Nombre mostrado; vacío → "?". */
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

type ReadingAiMessageRowProps = {
  m: ChatMessage;
  onUpsellClick: () => void;
};

function ReadingAiMessageRow({ m, onUpsellClick }: ReadingAiMessageRowProps) {
  const [showCTA, setShowCTA] = useState(false);

  useEffect(() => {
    if (m.behaviorUpsell) {
      const delay = 300 + Math.random() * 300;
      const t = setTimeout(() => setShowCTA(true), delay);
      return () => clearTimeout(t);
    }
  }, [m.behaviorUpsell]);

  const textBlock = (
    <p
      className={`mx-auto max-w-[520px] whitespace-pre-line leading-relaxed tracking-[0.01em] ${
        m.isInterpretation ? "text-[16px]" : "text-[15px]"
      }`}
    >
      {m.content}
    </p>
  );

  const cardImageEl = m.cardImageSrc ? (
    <div className="flex justify-center">
      <img
        src={m.cardImageSrc}
        alt={m.cardImageAlt ?? ""}
        className="h-auto w-28 rounded-xl shadow-md"
      />
    </div>
  ) : null;

  if (m.behaviorUpsell) {
    return (
      <div className="mr-8 flex items-start justify-start gap-2.5">
        <AiAvatar />
        <div className="flex min-w-0 max-w-[90%] flex-col items-center gap-3">
          {cardImageEl}
          <div className="w-full rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
            {textBlock}
          </div>
          {showCTA ? (
            <button
              type="button"
              onClick={onUpsellClick}
              className="w-full max-w-[min(100%,18rem)] rounded-xl border border-violet-500/40 bg-violet-950/35 px-4 py-2.5 text-center text-sm font-medium text-violet-100 shadow-[0_0_22px_-8px_rgba(139,92,246,0.45)] ring-1 ring-violet-500/30 transition hover:bg-violet-950/55"
            >
              Ver más profundamente ✨
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="mr-8 flex items-start justify-start gap-2.5">
      <AiAvatar />
      <div className="flex min-w-0 max-w-[90%] flex-col gap-2">
        {cardImageEl}
        <div className="w-full rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
          {textBlock}
        </div>
      </div>
    </div>
  );
}

type OnboardingPhase =
  | "await_name"
  | "await_name_confirm"
  | "await_clarity_question"
  | "after_onboarding";

export default function ReadingPage() {
  const { locale } = useLocale();
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "ai",
      content: NAME_QUESTIONS[0],
    },
  ]);
  const [clientMessage, setClientMessage] = useState<string | null>(null);
  const [input, setInput] = useState("");
  /** Nombre del usuario; futuro: hidratar desde BD / sesión al volver con login. */
  const [userName, setUserName] = useState("");
  const [onboardingPhase, setOnboardingPhase] =
    useState<OnboardingPhase>("await_name");
  /** Tras la primera tirada con carta; evita repetir ritual en cada envío. */
  const [hasDrawnFirstCard, setHasDrawnFirstCard] = useState(false);
  /** Mensajes del usuario desde la última carta revelada (se resetea al sacar carta). */
  const [messagesSinceLastCard, setMessagesSinceLastCard] = useState(0);
  /** Última carta revelada en la sesión (texto API y anticipación antes de una nueva tirada). */
  const [activeReadingCard, setActiveReadingCard] = useState<TarotCard | null>(
    null,
  );
  /** Memoria de la última respuesta de lectura (cartas con nombre y posición opcional). */
  const [cards, setCards] = useState<ReadingApiCard[]>([]);
  /** Ids de las últimas cartas reveladas (tamaño acotado; al elegir, se excluyen del sorteo). */
  const [recentlyDrawnCards, setRecentlyDrawnCards] = useState<string[]>([]);
  /** Reservado para persistencia / cooldown entre cartas. */
  const [lastCardTimestamp, setLastCardTimestamp] = useState<number | null>(null);
  // Local mock history (disabled; use previousReadings from Supabase + accordion only):
  // const [pastReadings, setPastReadings] = useState<StoredReading[]>([]);
  // const [showPreviousReadings, setShowPreviousReadings] = useState(false);
  // const [showHistory, setShowHistory] = useState(false);
  // const [selectedReading, setSelectedReading] = useState<SavedReading | null>(null);
  const [busy, setBusy] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [showTyping, setShowTyping] = useState(false);
  const [previousReadings, setPreviousReadings] = useState<
    SupabaseReadingRow[]
  >([]);
  const [showPrevious, setShowPrevious] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [userMessageCount, setUserMessageCount] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesContentRef = useRef<HTMLDivElement>(null);
  // const pastReadingsSectionRef = useRef<HTMLElement | null>(null);
  const lastMessageRef = useRef<HTMLDivElement | null>(null);
  const afterOnboardingUserMessageCountRef = useRef(0);
  const paywallRedirectScheduledRef = useRef(false);
  const resumeRestoredRef = useRef(false);

  /** Futuro: `session?.user?.image ?? null` desde el proveedor de auth. */
  const userImageUrlFromAuth: string | null = null;

  const scrollToBottom = useCallback(() => {
    const run = () => {
      lastMessageRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        run();
        setTimeout(run, 0);
        setTimeout(run, 80);
        setTimeout(run, 200);
        setTimeout(run, 400);
      });
    });
  }, []);

  /** Mensaje de usuario + input limpio + scroll al fondo (feedback inmediato tipo chat). */
  const flushUserSend = useCallback((text: string) => {
    const shouldTriggerUpsell =
      recordUserMessageAndMaybeTriggerBehaviorUpsell();
    setUserMessageCount((prev) => prev + 1);
    setMessages((prev) => {
      const next = [
        ...prev,
        { id: newId(), role: "user" as const, content: text },
      ];
      if (shouldTriggerUpsell) {
        return [
          ...next,
          {
            id: newId(),
            role: "ai" as const,
            content: pickRandom(UPSELL_MESSAGES),
            behaviorUpsell: true,
          },
        ];
      }
      return next;
    });
    setInput("");
    const el = scrollContainerRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.scrollTo({
          top: el.scrollHeight,
          behavior: "smooth",
        });
      });
    });
  }, []);

  useLayoutEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
    });
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setUser(session.user);
        setShowLogin(false);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (onboardingPhase !== "after_onboarding") {
      setShowLogin(false);
    }
  }, [onboardingPhase]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(NORYA_RESUME_STATE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        messages?: ChatMessage[];
        activeReadingCard?: TarotCard | null;
        phase?: OnboardingPhase;
        hasDrawnFirstCard?: boolean;
        afterOnboardingUserMessageCount?: number;
        messagesSinceLastCard?: number;
        clientMessage?: string | null;
      };
      if (!parsed.messages || !Array.isArray(parsed.messages)) {
        sessionStorage.removeItem(NORYA_RESUME_STATE_KEY);
        return;
      }
      resumeRestoredRef.current = true;
      setMessages(parsed.messages);
      setActiveReadingCard(
        parsed.activeReadingCard !== undefined
          ? parsed.activeReadingCard
          : null,
      );
      if (parsed.phase) {
        setOnboardingPhase(parsed.phase);
      }
      if (typeof parsed.hasDrawnFirstCard === "boolean") {
        setHasDrawnFirstCard(parsed.hasDrawnFirstCard);
      }
      if (typeof parsed.afterOnboardingUserMessageCount === "number") {
        afterOnboardingUserMessageCountRef.current =
          parsed.afterOnboardingUserMessageCount;
      }
      if (typeof parsed.messagesSinceLastCard === "number") {
        setMessagesSinceLastCard(parsed.messagesSinceLastCard);
      }
      if (parsed.clientMessage !== undefined) {
        setClientMessage(parsed.clientMessage);
      }
      sessionStorage.removeItem(NORYA_RESUME_STATE_KEY);
    } catch {
      try {
        sessionStorage.removeItem(NORYA_RESUME_STATE_KEY);
      } catch {
        /* private mode */
      }
    }
  }, []);

  useEffect(() => {
    if (resumeRestoredRef.current) return;
    const selected = pickRandom(NAME_QUESTIONS);
    setClientMessage(selected);
    setMessages((prev) => {
      if (prev.length !== 1 || prev[0]?.id !== "welcome") return prev;
      return [{ ...prev[0], content: selected }, ...prev.slice(1)];
    });
  }, []);

  useEffect(() => {
    // setPastReadings(loadReadings());
    setTimeout(() => {
      lastMessageRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }, 100);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const success = params.get("success");
    const plan = params.get("plan");

    console.log("Stripe return check:");
    console.log("success:", success);
    console.log("plan:", plan);

    if (success === "true" && plan) {
      try {
        localStorage.setItem("norya_plan", plan);
        console.log("Saved plan in localStorage:", plan);
      } catch {
        /* private mode */
      }
      trackPurchase({ plan });
      window.history.replaceState({}, document.title, "/reading");
    }
  }, []);

  useEffect(() => {
    let storedPlan: string | null = null;
    try {
      storedPlan = localStorage.getItem("norya_plan");
    } catch {
      /* private mode */
    }
    console.log("Current stored plan:", storedPlan);
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const { data } = await supabase
          .from("readings")
          .select("*")
          .order("created_at", { ascending: false });
        setPreviousReadings(
          Array.isArray(data) ? (data as SupabaseReadingRow[]) : [],
        );
        const { data: readingsAuth } = await supabase.auth.getUser();
        if (!readingsAuth.user) {
          setUserName("");
        }
      } catch (error) {
        console.error("Error loading readings from Supabase:", error);
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (cancelled) return;

        if (resumeRestoredRef.current) {
          if (session?.user) {
            trackCompleteRegistrationOnce(session.user.id);
            const nameFromAuth = displayNameFromUser(session.user);
            setUserName(nameFromAuth);
            try {
              localStorage.setItem(NORYA_USER_NAME_KEY, nameFromAuth);
            } catch {
              /* private mode */
            }
          }
          return;
        }

        if (session?.user) {
          trackCompleteRegistrationOnce(session.user.id);
          const nameFromAuth = displayNameFromUser(session.user);
          const firstName = firstNameFromDisplayName(nameFromAuth);
          let hasVisited = false;
          try {
            hasVisited = localStorage.getItem(NORYA_HAS_VISITED_KEY) === "true";
          } catch {
            /* private mode */
          }

          setUserName(nameFromAuth);
          try {
            localStorage.setItem(NORYA_USER_NAME_KEY, nameFromAuth);
          } catch {
            /* private mode */
          }

          if (!hasVisited) {
            const confirmText = pickRandom(NAME_CONFIRMATIONS).replace(
              "{{name}}",
              firstName,
            );
            setOnboardingPhase("await_name_confirm");
            setMessages([
              {
                id: newId(),
                role: "ai",
                content: confirmText,
              },
            ]);
            try {
              localStorage.setItem(NORYA_HAS_VISITED_KEY, "true");
            } catch {
              /* private mode */
            }
          } else {
            setOnboardingPhase("await_clarity_question");
            setMessages([
              {
                id: newId(),
                role: "ai",
                content: pickReadingReturnWelcome(readStoredLocaleSync()),
              },
            ]);
          }
          return;
        }

        if (user) {
          const storedName = localStorage.getItem(NORYA_USER_NAME_KEY);
          if (storedName?.trim()) {
            const name = storedName.trim();
            setUserName(name);
            setOnboardingPhase("await_clarity_question");
            setMessages([
              {
                id: newId(),
                role: "ai",
                content: pickReadingReturnWelcome(readStoredLocaleSync()),
              },
            ]);
          }
        }
      } catch {
        /* private mode / storage */
      }
      const { data: hydrationAuth } = await supabase.auth.getUser();
      if (!hydrationAuth.user) {
        setUserName("");
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  // useEffect(() => {
  //   if (selectedReading) {
  //     scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  //   }
  // }, [selectedReading]);

  useEffect(() => {
    const inner = messagesContentRef.current;
    if (!inner) return;
    const ro = new ResizeObserver(() => {
      scrollToBottom();
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [scrollToBottom]);

  function startRitualFlow(questionText: string) {
    setBusy(true);

    const drawnCard = pickRandomCardAvoidingRecent(recentlyDrawnCards);
    setRecentlyDrawnCards((prev) =>
      [...prev, drawnCard.id].slice(-MAX_RECENT_DRAWN_CARDS),
    );
    const emotionalAck = pickRandom(EMOTIONAL_ACK_VARIATIONS);
    const focusInvite = pickRandom(FOCUS_INVITATION_VARIATIONS);
    const cardReveal = pickRandom(cardRevealVariationsFor(drawnCard.displayName));
    const [softBridgeA, softBridgeB] = pickTwoSoftBridges();

    const loadingId = newId();
    const typingIds = {
      t1: newId(),
      t2: newId(),
      t3: newId(),
      t4: newId(),
      t5: newId(),
      t5b: newId(),
      t6: newId(),
    };

    /* El mensaje del usuario ya está en el chat (handleSend / flushUserSend). */

    /* Tiempos acumulados desde el envío (ms): ritual muy pausado y deliberado. */
    const afterUser = 1600;
    const dur1 = 2200;
    const pause1 = 2600;
    const dur2 = 2400;
    const pause2 = 4500;
    const dur3 = 1000;
    const pauseBeforeLoading = 0;
    const durTypingBeforeCard = 1800;
    const pause4 = 2200;
    const dur5 = 1400;
    const pause5 = 2400;
    const dur6 = 2600;

    let t = afterUser;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t1,
          role: "ai",
          content: TYPING.escribiendo,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur1;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t1);
        return [...rest, { id: newId(), role: "ai", content: emotionalAck }];
      });
    }, t);
    t += pause1;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t2,
          role: "ai",
          content: TYPING.escuchando,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur2;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t2);
        return [...rest, { id: newId(), role: "ai", content: focusInvite }];
      });
    }, t);
    t += pause2;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t3,
          role: "ai",
          content: TYPING.consultando,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur3;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t3);
        return [
          ...rest,
          { id: loadingId, role: "ai", content: "Consultando las cartas..." },
        ];
      });
    }, t + pauseBeforeLoading);
    t += pauseBeforeLoading + LOADING_MS;

    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== loadingId);
        return [
          ...rest,
          {
            id: typingIds.t4,
            role: "ai",
            content: TYPING.interpretando,
            isTyping: true,
          },
        ];
      });
    }, t);
    t += durTypingBeforeCard;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t4);
        return [
          ...rest,
          {
            id: newId(),
            role: "ai",
            content: cardReveal,
            cardImageSrc: drawnCard.imageSrc,
            cardImageAlt: drawnCard.displayName,
          },
        ];
      });
    }, t);
    t += pause4;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t5,
          role: "ai",
          content: TYPING.escribiendo,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur5;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t5);
        return [...rest, { id: newId(), role: "ai", content: softBridgeA }];
      });
    }, t);
    t += pause5;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t5b,
          role: "ai",
          content: TYPING.escribiendo,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur5;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t5b);
        return [...rest, { id: newId(), role: "ai", content: softBridgeB }];
      });
    }, t);
    t += PAUSE_BETWEEN_SOFT_BRIDGES_MS;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t6,
          role: "ai",
          content: TYPING.interpretando,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur6;
    const finalTypingId = newId();
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t6);
        return [
          ...rest,
          {
            id: finalTypingId,
            role: "ai",
            content: TYPING.interpretando,
            isTyping: true,
          },
        ];
      });

      void (async () => {
        const interpretationTypingMinMs = 2200;
        const interpretationStartedAt = Date.now();
        try {
          if (showLogin) return;
          const res = await fetch("/api/reading", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userQuestion: questionText,
              userName: userName.trim(),
              card: drawnCard.displayName,
              followUp: false,
              userStyle: getStoredUserStyle(),
            }),
          });
          const data = (await res.json()) as {
            reply?: string;
            cards?: ReadingApiCard[];
          };
          if (!res.ok || !data.reply?.trim()) throw new Error();
          const replyText = data.reply.trim();
          if (data.cards && data.cards.length > 0) {
            setCards(data.cards);
          }
          const elapsed = Date.now() - interpretationStartedAt;
          if (elapsed < interpretationTypingMinMs) {
            await delay(interpretationTypingMinMs - elapsed);
          }
          setIsTyping(true);
          setShowTyping(true);
          await delay(naturalReplyPauseMs());
          const replyMsgId = newId();
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== finalTypingId);
            return [
              ...(data.cards && data.cards.length > 0
                ? markMessagesAsHistory(rest)
                : rest),
              {
                id: replyMsgId,
                role: "ai",
                content: replyText,
                isInterpretation: true,
                isHistory: false,
              },
            ];
          });
          void saveReadingToSupabase({
            question: questionText,
            card: drawnCard.displayName,
            answer: replyText,
          });
          setIsTyping(false);
          setTimeout(() => {
            setShowTyping(false);
          }, 150);
          // if (data.cards && data.cards.length > 0) {
          //   setPastReadings(
          //     appendReading({
          //       question: questionText,
          //       cards: data.cards.map((c) => ({
          //         name: c.name,
          //         ...(c.position != null ? { position: c.position } : {}),
          //       })),
          //       reply: replyText,
          //       timestamp: Date.now(),
          //     }),
          //   );
          // }
        } catch {
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== finalTypingId);
            return [
              ...rest,
              {
                id: newId(),
                role: "ai",
                content:
                  "Ahora mismo no puedo completar la lectura. Respira un momento e inténtalo de nuevo.",
              },
            ];
          });
        } finally {
          setHasDrawnFirstCard(true);
          setActiveReadingCard(drawnCard);
          setMessagesSinceLastCard(0);
          setLastCardTimestamp(Date.now());
          setBusy(false);
        }
      })();
    }, t);
  }

  /**
   * Segunda (y siguientes) tiradas: mismo ritual sin repetir el mensaje del usuario (ya está en el chat).
   */
  function startSecondaryCardRitual(questionText: string) {
    setBusy(true);

    const drawnCard = pickRandomCardAvoidingRecent(recentlyDrawnCards);
    setRecentlyDrawnCards((prev) =>
      [...prev, drawnCard.id].slice(-MAX_RECENT_DRAWN_CARDS),
    );
    const emotionalAck = pickRandom(EMOTIONAL_ACK_VARIATIONS);
    const focusInvite = pickRandom(FOCUS_INVITATION_VARIATIONS);
    const cardReveal = pickRandom(cardRevealVariationsFor(drawnCard.displayName));
    const [softBridgeA, softBridgeB] = pickTwoSoftBridges();

    const loadingId = newId();
    const typingIds = {
      t1: newId(),
      t2: newId(),
      t3: newId(),
      t4: newId(),
      t5: newId(),
      t5b: newId(),
      t6: newId(),
    };

    const afterUser = 1600;
    const dur1 = 2200;
    const pause1 = 2600;
    const dur2 = 2400;
    const pause2 = 4500;
    const dur3 = 1000;
    const pauseBeforeLoading = 0;
    const durTypingBeforeCard = 1800;
    const pause4 = 2200;
    const dur5 = 1400;
    const pause5 = 2400;
    const dur6 = 2600;

    let t = afterUser;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t1,
          role: "ai",
          content: TYPING.escribiendo,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur1;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t1);
        return [...rest, { id: newId(), role: "ai", content: emotionalAck }];
      });
    }, t);
    t += pause1;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t2,
          role: "ai",
          content: TYPING.escuchando,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur2;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t2);
        return [...rest, { id: newId(), role: "ai", content: focusInvite }];
      });
    }, t);
    t += pause2;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t3,
          role: "ai",
          content: TYPING.consultando,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur3;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t3);
        return [
          ...rest,
          { id: loadingId, role: "ai", content: "Consultando las cartas..." },
        ];
      });
    }, t + pauseBeforeLoading);
    t += pauseBeforeLoading + LOADING_MS;

    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== loadingId);
        return [
          ...rest,
          {
            id: typingIds.t4,
            role: "ai",
            content: TYPING.interpretando,
            isTyping: true,
          },
        ];
      });
    }, t);
    t += durTypingBeforeCard;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t4);
        return [
          ...rest,
          {
            id: newId(),
            role: "ai",
            content: cardReveal,
            cardImageSrc: drawnCard.imageSrc,
            cardImageAlt: drawnCard.displayName,
          },
        ];
      });
    }, t);
    t += pause4;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t5,
          role: "ai",
          content: TYPING.escribiendo,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur5;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t5);
        return [...rest, { id: newId(), role: "ai", content: softBridgeA }];
      });
    }, t);
    t += pause5;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t5b,
          role: "ai",
          content: TYPING.escribiendo,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur5;
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t5b);
        return [...rest, { id: newId(), role: "ai", content: softBridgeB }];
      });
    }, t);
    t += PAUSE_BETWEEN_SOFT_BRIDGES_MS;

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: typingIds.t6,
          role: "ai",
          content: TYPING.interpretando,
          isTyping: true,
        },
      ]);
    }, t);
    t += dur6;
    const finalTypingId = newId();
    setTimeout(() => {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingIds.t6);
        return [
          ...rest,
          {
            id: finalTypingId,
            role: "ai",
            content: TYPING.interpretando,
            isTyping: true,
          },
        ];
      });

      void (async () => {
        const interpretationTypingMinMs = 2200;
        const interpretationStartedAt = Date.now();
        try {
          if (showLogin) return;
          const res = await fetch("/api/reading", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userQuestion: questionText,
              userName: userName.trim(),
              card: drawnCard.displayName,
              followUp: false,
              userStyle: getStoredUserStyle(),
            }),
          });
          const data = (await res.json()) as {
            reply?: string;
            cards?: ReadingApiCard[];
          };
          if (!res.ok || !data.reply?.trim()) throw new Error();
          const replyText = data.reply.trim();
          if (data.cards && data.cards.length > 0) {
            setCards(data.cards);
          }
          const elapsed = Date.now() - interpretationStartedAt;
          if (elapsed < interpretationTypingMinMs) {
            await delay(interpretationTypingMinMs - elapsed);
          }
          setIsTyping(true);
          setShowTyping(true);
          await delay(naturalReplyPauseMs());
          const replyMsgId = newId();
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== finalTypingId);
            return [
              ...(data.cards && data.cards.length > 0
                ? markMessagesAsHistory(rest)
                : rest),
              {
                id: replyMsgId,
                role: "ai",
                content: replyText,
                isInterpretation: true,
                isHistory: false,
              },
            ];
          });
          void saveReadingToSupabase({
            question: questionText,
            card: drawnCard.displayName,
            answer: replyText,
          });
          setIsTyping(false);
          setTimeout(() => {
            setShowTyping(false);
          }, 150);
          // if (data.cards && data.cards.length > 0) {
          //   setPastReadings(
          //     appendReading({
          //       question: questionText,
          //       cards: data.cards.map((c) => ({
          //         name: c.name,
          //         ...(c.position != null ? { position: c.position } : {}),
          //       })),
          //       reply: replyText,
          //       timestamp: Date.now(),
          //     }),
          //   );
          // }
        } catch {
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== finalTypingId);
            return [
              ...rest,
              {
                id: newId(),
                role: "ai",
                content:
                  "Ahora mismo no puedo completar la lectura. Respira un momento e inténtalo de nuevo.",
              },
            ];
          });
        } finally {
          setActiveReadingCard(drawnCard);
          setMessagesSinceLastCard(0);
          setLastCardTimestamp(Date.now());
          setBusy(false);
        }
      })();
    }, t);
  }

  /**
   * Anticipación (IA) y luego segunda tirada; el disparo lo decide el código, no el modelo.
   */
  async function startAnticipationThenSecondCardRitual(userText: string) {
    const typingId = newId();
    const pauseBeforeTyping = 600;

    await delay(pauseBeforeTyping);

    setMessages((prev) => [
      ...prev,
      {
        id: typingId,
        role: "ai",
        content: TYPING.escribiendo,
        isTyping: true,
      },
    ]);

    try {
      if (showLogin) return;
      const res = await fetch("/api/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userQuestion: userText,
          userName: userName.trim(),
          card: activeReadingCard!.displayName,
          intent: "anticipation",
          userStyle: getStoredUserStyle(),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        error?: string;
        cards?: ReadingApiCard[];
      };
      if (!res.ok || !data.reply?.trim()) throw new Error();
      const replyText = data.reply.trim();
      if (data.cards && data.cards.length > 0) {
        setCards(data.cards);
      }
      setIsTyping(true);
      setShowTyping(true);
      await delay(naturalReplyPauseMs());
      const replyMsgId = newId();
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingId);
        return [
          ...(data.cards && data.cards.length > 0
            ? markMessagesAsHistory(rest)
            : rest),
          {
            id: replyMsgId,
            role: "ai",
            content: replyText,
            isInterpretation: data.cards && data.cards.length > 0,
            isHistory: false,
          },
        ];
      });
      // void saveReadingToSupabase({
      //   question: userText,
      //   card: activeReadingCard!.displayName,
      //   answer: replyText,
      // });
      setIsTyping(false);
      setTimeout(() => {
        setShowTyping(false);
      }, 150);
      // if (data.cards && data.cards.length > 0) {
      //   setPastReadings(
      //     appendReading({
      //       question: userText,
      //       cards: data.cards.map((c) => ({
      //         name: c.name,
      //         ...(c.position != null ? { position: c.position } : {}),
      //       })),
      //       reply: replyText,
      //       timestamp: Date.now(),
      //     }),
      //   );
      // }
    } catch {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingId);
        return [
          ...rest,
          {
            id: newId(),
            role: "ai",
            content:
              "Siento que hay una capa que aún no se ha mostrado del todo...",
          },
        ];
      });
    } finally {
      setBusy(false);
    }

    await delay(1600);
    startSecondaryCardRitual(userText);
  }

  /**
   * Solo texto tras la primera carta (sin nueva tirada). El mensaje del usuario ya está en el chat.
   */
  async function startFollowUpConversation(userText: string) {
    setBusy(true);
    const typingId = newId();
    const pauseBeforeTyping = 1200;
    const minTypingVisibleMs = 2200;

    await delay(pauseBeforeTyping);

    setMessages((prev) => [
      ...prev,
      {
        id: typingId,
        role: "ai",
        content: TYPING.escribiendo,
        isTyping: true,
      },
    ]);

    const typingStartedAt = Date.now();

    try {
      if (showLogin) return;
      const res = await fetch("/api/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userQuestion: userText,
          userName: userName.trim(),
          card: activeReadingCard!.displayName,
          followUp: true,
          userStyle: getStoredUserStyle(),
          ...(cards.length > 0 ? { previousCards: cards } : {}),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        error?: string;
        cards?: ReadingApiCard[];
      };
      if (!res.ok || !data.reply?.trim()) {
        throw new Error(data.error ?? "request failed");
      }
      const replyText = data.reply.trim();
      /* Seguimiento: actualizar memoria de cartas para la API, sin mostrarlas en el chat. */
      if (data.cards && data.cards.length > 0) {
        setCards(data.cards);
      }
      const elapsed = Date.now() - typingStartedAt;
      if (elapsed < minTypingVisibleMs) {
        await delay(minTypingVisibleMs - elapsed);
      }
      setIsTyping(true);
      setShowTyping(true);
      await delay(naturalReplyPauseMs());
      const replyMsgId = newId();
      /* Solo la primera respuesta de una tirada lleva cartas + revelación; el seguimiento es solo texto. */
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingId);
        return [
          ...rest,
          {
            id: replyMsgId,
            role: "ai",
            content: replyText,
            isInterpretation: true,
          },
        ];
      });
      // void saveReadingToSupabase({
      //   question: userText,
      //   card: activeReadingCard!.displayName,
      //   answer: replyText,
      // });
      setIsTyping(false);
      setTimeout(() => {
        setShowTyping(false);
      }, 150);
    } catch {
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== typingId);
        return [
          ...rest,
          {
            id: newId(),
            role: "ai",
            content:
              "Ahora mismo no puedo completar la lectura. Respira un momento e inténtalo de nuevo.",
          },
        ];
      });
    } finally {
      setBusy(false);
    }
  }

  function handleSend() {
    const text = input.trim();
    if (!text || busy) return;

    // 🔒 LOGIN GATE (ultra safe)
    // 4 mensajes de usuario tras el onboarding (nombre/confirm/claridad) → el 5.º intento pide login.
    const totalUserMessages = messages.filter((m) => m.role === "user").length;
    const ONBOARDING_USER_MESSAGES = 3;
    const postOnboardingUserMessages = Math.max(
      0,
      totalUserMessages - ONBOARDING_USER_MESSAGES,
    );

    if (
      !user &&
      onboardingPhase === "after_onboarding" &&
      hasDrawnFirstCard &&
      postOnboardingUserMessages >= 4
    ) {
      setShowLogin(true);
      return;
    }

    updateNoryaUserStyleFromMessage(text);

    if (onboardingPhase === "await_name_confirm") {
      flushUserSend(text);
      const trimmed = text.trim();
      if (trimmed && trimmed !== userName.trim()) {
        setUserName(trimmed);
        try {
          localStorage.setItem(NORYA_USER_NAME_KEY, trimmed);
        } catch {
          /* private mode */
        }
      }
      setBusy(true);
      const typingId = newId();
      const pauseBeforeTyping = 450;
      const typingVisible = 950;

      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: typingId,
            role: "ai",
            content: TYPING.escribiendo,
            isTyping: true,
          },
        ]);
      }, pauseBeforeTyping);

      setTimeout(() => {
        try {
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== typingId);
            return [
              ...rest,
              {
                id: newId(),
                role: "ai",
                content: pickReadingReturnWelcome(locale),
              },
            ];
          });
          setOnboardingPhase("await_clarity_question");
        } finally {
          setBusy(false);
        }
      }, pauseBeforeTyping + typingVisible);
      return;
    }

    if (onboardingPhase === "await_name") {
      flushUserSend(text);
      setBusy(true);
      setUserName(text);
      try {
        localStorage.setItem(NORYA_USER_NAME_KEY, text.trim());
      } catch {
        /* private mode */
      }
      const typingId = newId();
      const pauseBeforeTyping = 450;
      const typingVisible = 950;

      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: typingId,
            role: "ai",
            content: TYPING.escribiendo,
            isTyping: true,
          },
        ]);
      }, pauseBeforeTyping);

      setTimeout(() => {
        try {
          const displayName = text.trim();
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== typingId);
            return [
              ...rest,
              {
                id: newId(),
                role: "ai",
                content: pickReadingReturnWelcome(locale),
              },
            ];
          });
          setOnboardingPhase("await_clarity_question");
        } finally {
          setBusy(false);
        }
      }, pauseBeforeTyping + typingVisible);
      return;
    }

    if (onboardingPhase === "await_clarity_question") {
      flushUserSend(text);
      afterOnboardingUserMessageCountRef.current += 1;
      setOnboardingPhase("after_onboarding");
      setUserMessageCount(0);
      startRitualFlow(text);
      return;
    }

    if (onboardingPhase === "after_onboarding") {
      if (hasDrawnFirstCard) {
        const nextCount = afterOnboardingUserMessageCountRef.current + 1;
        let storedPlan: string | null = null;
        try {
          storedPlan = localStorage.getItem("norya_plan");
        } catch {
          /* private mode */
        }
        console.log("Paywall check - current plan:", storedPlan);
        if (nextCount >= FREE_AFTER_ONBOARDING_MESSAGE_THRESHOLD) {
          if (!paywallRedirectScheduledRef.current) {
            paywallRedirectScheduledRef.current = true;
            setInput("");
            setMessages((prev) => {
              try {
                sessionStorage.setItem(
                  NORYA_RESUME_STATE_KEY,
                  JSON.stringify({
                    messages: prev,
                    activeReadingCard,
                    phase: onboardingPhase,
                    hasDrawnFirstCard,
                    afterOnboardingUserMessageCount:
                      afterOnboardingUserMessageCountRef.current,
                    messagesSinceLastCard,
                    clientMessage,
                  }),
                );
              } catch {
                /* private mode */
              }
              return [
                ...prev,
                {
                  id: newId(),
                  role: "ai",
                  content:
                    "Lo que estás empezando a ver es solo una parte…\nPara seguir profundizando, necesitas desbloquear tu lectura.",
                },
              ];
            });
            setTimeout(() => {
              window.location.href = "/paywall";
            }, 800 + Math.random() * 400);
          }
          return;
        }
        afterOnboardingUserMessageCountRef.current += 1;
        flushUserSend(text);
        if (nextCount === 6) {
          setMessages((prev) => [
            ...prev,
            {
              id: newId(),
              role: "ai",
              content:
                "Siento que estamos llegando a una parte más profunda…\ncomo si algo empezara a revelarse, pero aún no del todo…",
            },
          ]);
        }
        const nextSince = messagesSinceLastCard + 1;
        setMessagesSinceLastCard(nextSince);
        const score = computeStrongMomentScore(text, nextSince);
        if (shouldTriggerAdditionalCard(score, nextSince)) {
          setBusy(true);
          void startAnticipationThenSecondCardRitual(text);
        } else {
          void startFollowUpConversation(text);
        }
        return;
      }
      /* Primera tirada aún sin carta revelada: suele ir acompañada de busy; no relanzar ritual. */
      return;
    }
  }

  const inputPlaceholder =
    onboardingPhase === "await_name"
      ? tChat(locale, "readingNamePlaceholder")
      : onboardingPhase === "await_name_confirm"
        ? tChat(locale, "readingNameConfirmPlaceholder")
        : tChat(locale, "inputPlaceholder");

  const loginSoftMessage = useMemo(() => {
    if (!showLogin) return "";
    return pickSoftLoginCopy(locale);
  }, [showLogin, locale]);

  const previousMessages = messages.filter((m) => m.isHistory);
  const currentMessages = messages.filter((m) => !m.isHistory);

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
          <section
            className="rounded-xl border border-white/10 bg-neutral-900/45 px-3 py-3 ring-1 ring-white/5"
            aria-label="Lecturas guardadas en tu cuenta"
          >
            <button
              type="button"
              onClick={() => setShowPrevious((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 text-left text-sm text-neutral-300 transition hover:text-neutral-100"
            >
              <span>
                Lecturas anteriores {showPrevious ? "↑" : "↓"}
              </span>
            </button>
            {showPrevious ? (
              previousReadings.length === 0 ? (
                <p className="mt-3 text-sm text-neutral-500">
                  Tu historial de lecturas aparecerá aquí.
                </p>
              ) : (
                <div className="mt-3 space-y-4">
                  {previousReadings.map((reading, idx) => (
                    <div
                      key={reading.id ?? `${reading.created_at ?? "r"}-${idx}`}
                      className="border-b border-white/5 pb-4 last:border-b-0 last:pb-0"
                    >
                      <div>
                        <p className="font-semibold text-neutral-100">
                          {reading.card ?? ""}
                        </p>
                        <p className="text-sm opacity-70 text-neutral-300">
                          {reading.question ?? ""}
                        </p>
                        <p className="text-sm text-neutral-200">
                          {reading.answer ?? ""}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : null}
          </section>
          <div ref={messagesContentRef} className="space-y-5">
          {previousMessages.length > 0 ? (
            <div className="space-y-5">
              {previousMessages.map((m) => (
                <div key={m.id}>
                  {m.role === "ai" ? (
                    <ReadingAiMessageRow
                      m={m}
                      onUpsellClick={() => router.push("/paywall")}
                    />
                  ) : (
                    <div className="ml-8 flex items-start justify-end gap-2.5">
                      <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-200 px-4 py-3 text-left text-sm leading-relaxed text-neutral-900">
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                      <UserAvatar
                        imageUrl={userImageUrlFromAuth}
                        name={userName.trim() || null}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : null}
          {currentMessages.map((m, index) => {
            const isLast = index === currentMessages.length - 1;
            return (
              <div
                key={m.id}
                ref={isLast ? lastMessageRef : undefined}
              >
                {m.role === "ai" ? (
                  <ReadingAiMessageRow
                    m={m}
                    onUpsellClick={() => router.push("/paywall")}
                  />
                ) : (
                  <div className="ml-8 flex items-start justify-end gap-2.5">
                    <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-200 px-4 py-3 text-left text-sm leading-relaxed text-neutral-900">
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                    <UserAvatar
                      imageUrl={userImageUrlFromAuth}
                      name={userName.trim() || null}
                    />
                  </div>
                )}
              </div>
            );
          })}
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

        <div
          className="fixed bottom-0 left-0 right-0 z-[60] border-t border-white/10 bg-black/80 px-4 pt-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
        >
          <form
            className="mx-auto flex max-w-md gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={inputPlaceholder}
              autoComplete={
                onboardingPhase === "await_name" ||
                onboardingPhase === "await_name_confirm"
                  ? "name"
                  : "off"
              }
              disabled={busy}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy}
              className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 disabled:opacity-50"
            >
              {tChat(locale, "send")}
            </button>
          </form>
        </div>
      </div>

      {showLogin && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">
          <div className="pointer-events-auto bg-neutral-900 text-white p-6 rounded-2xl max-w-sm w-full text-center">
            <p className="mb-4 whitespace-pre-line leading-relaxed">
              {loginSoftMessage}
            </p>

            <button
              className="w-full mb-2 py-3 rounded-xl bg-white text-black"
              type="button"
              onClick={async () =>
                await supabase.auth.signInWithOAuth({ provider: "google" })
              }
            >
              {tChat(locale, "softLoginGoogle")}
            </button>

            <button
              className="w-full mb-2 py-3 rounded-xl bg-blue-600 text-white"
              type="button"
              onClick={async () =>
                await supabase.auth.signInWithOAuth({ provider: "facebook" })
              }
            >
              {tChat(locale, "softLoginFacebook")}
            </button>

            <button
              className="w-full py-3 rounded-xl bg-neutral-700 text-white"
              type="button"
              onClick={() => alert("Magic email flow here")}
            >
              {tChat(locale, "softLoginEmail")}
            </button>
          </div>
        </div>
      )}

      {/* Local saved-reading modal (disabled with local mock history):
      {selectedReading ? (
        <div ...>
          ...
        </div>
      ) : null}
      */}
    </main>
  );
}
