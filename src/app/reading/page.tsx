"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { tarotCards, type TarotCard } from "@/lib/tarotCards";
import {
  appendReading,
  loadReadings,
  NORYA_USER_NAME_KEY,
  type StoredReading,
} from "@/lib/readingsStorage";
import { supabase } from "@/lib/supabase/client";

/** Marca visita alla lettura per utenti autenticati (solo client; nessun backend). */
const NORYA_HAS_VISITED_KEY = "norya_has_visited";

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

/** Alias coherente con el modelo persistido (lectura guardada). */
type SavedReading = StoredReading;

/** Últimas cartas sacadas en la sesión (por id); evita repetición inmediata. */
const MAX_RECENT_DRAWN_CARDS = 5;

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

/** Ritardo dopo lo scroll smooth e prima di mostrare/nascondere elenco lecturas (apertura e chiusura allineate). */
const PREVIOUS_READINGS_SCROLL_DELAY_MS = 300;

type ReadingApiCard = { name: string; position?: string };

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

/** Primer mensaje fijo (mismo en servidor y cliente) para hidratación. */
const ONBOARDING_FIRST_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "ai",
  content:
    "Hola...\n\nAntes de comenzar, me gustaría conocerte un poco.\n\n¿Cuál es tu nombre?",
};

type OnboardingPhase =
  | "await_name"
  | "await_clarity_question"
  | "after_onboarding";

export default function ReadingPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    ONBOARDING_FIRST_MESSAGE,
  ]);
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
  const [pastReadings, setPastReadings] = useState<StoredReading[]>([]);
  /** Bloque superior de historial: compacto vs sección expandida (mismo estado al abrir/cerrar). */
  const [showPreviousReadings, setShowPreviousReadings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedReading, setSelectedReading] = useState<SavedReading | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [showTyping, setShowTyping] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesContentRef = useRef<HTMLDivElement>(null);
  const pastReadingsSectionRef = useRef<HTMLElement | null>(null);
  const lastMessageRef = useRef<HTMLDivElement | null>(null);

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
    setMessages((prev) => [
      ...prev,
      { id: newId(), role: "user", content: text },
    ]);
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
    setPastReadings(loadReadings());
    setTimeout(() => {
      lastMessageRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }, 100);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (cancelled) return;

        if (session?.user) {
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
          setOnboardingPhase("await_clarity_question");

          if (!hasVisited) {
            setMessages([
              {
                id: newId(),
                role: "ai",
                content: `Hola ${firstName}...
Hay algo en el momento en que llegas aquí que no es casual.

Tómate un instante para respirar...
y deja que tu pregunta emerja con suavidad.

¿Sobre qué sientes que necesitas claridad ahora?`,
              },
            ]);
            try {
              localStorage.setItem(NORYA_HAS_VISITED_KEY, "true");
            } catch {
              /* private mode */
            }
          } else {
            setMessages([
              {
                id: newId(),
                role: "ai",
                content: `${firstName}...
Siento que algo en tu camino te ha traído de vuelta hasta aquí.

A veces no es la misma pregunta,
sino una nueva forma de mirarla.

Cuéntame...
¿qué es lo que hoy se mueve dentro de ti?`,
              },
            ]);
          }
          return;
        }

        const storedName = localStorage.getItem(NORYA_USER_NAME_KEY);
        if (storedName?.trim()) {
          const name = storedName.trim();
          setUserName(name);
          setOnboardingPhase("await_clarity_question");
          setMessages([
            {
              id: newId(),
              role: "ai",
              content: `Hola de nuevo, ${name}.\n\n¿Sobre qué te gustaría tener claridad hoy?`,
            },
          ]);
        }
      } catch {
        /* private mode / storage */
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (selectedReading) {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [selectedReading]);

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
    const softBridge = pickRandom(SOFT_BRIDGE_VARIATIONS);

    const loadingId = newId();
    const typingIds = {
      t1: newId(),
      t2: newId(),
      t3: newId(),
      t4: newId(),
      t5: newId(),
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
        return [...rest, { id: newId(), role: "ai", content: softBridge }];
      });
    }, t);
    t += pause5;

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
          const res = await fetch("/api/reading", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userQuestion: questionText,
              userName: userName.trim(),
              card: drawnCard.displayName,
              followUp: false,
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
          setIsTyping(false);
          setTimeout(() => {
            setShowTyping(false);
          }, 150);
          if (data.cards && data.cards.length > 0) {
            setPastReadings(
              appendReading({
                question: questionText,
                cards: data.cards.map((c) => ({
                  name: c.name,
                  ...(c.position != null ? { position: c.position } : {}),
                })),
                reply: replyText,
                timestamp: Date.now(),
              }),
            );
          }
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
    const softBridge = pickRandom(SOFT_BRIDGE_VARIATIONS);

    const loadingId = newId();
    const typingIds = {
      t1: newId(),
      t2: newId(),
      t3: newId(),
      t4: newId(),
      t5: newId(),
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
        return [...rest, { id: newId(), role: "ai", content: softBridge }];
      });
    }, t);
    t += pause5;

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
          const res = await fetch("/api/reading", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userQuestion: questionText,
              userName: userName.trim(),
              card: drawnCard.displayName,
              followUp: false,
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
          setIsTyping(false);
          setTimeout(() => {
            setShowTyping(false);
          }, 150);
          if (data.cards && data.cards.length > 0) {
            setPastReadings(
              appendReading({
                question: questionText,
                cards: data.cards.map((c) => ({
                  name: c.name,
                  ...(c.position != null ? { position: c.position } : {}),
                })),
                reply: replyText,
                timestamp: Date.now(),
              }),
            );
          }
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
      const res = await fetch("/api/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userQuestion: userText,
          userName: userName.trim(),
          card: activeReadingCard!.displayName,
          intent: "anticipation",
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
      setIsTyping(false);
      setTimeout(() => {
        setShowTyping(false);
      }, 150);
      if (data.cards && data.cards.length > 0) {
        setPastReadings(
          appendReading({
            question: userText,
            cards: data.cards.map((c) => ({
              name: c.name,
              ...(c.position != null ? { position: c.position } : {}),
            })),
            reply: replyText,
            timestamp: Date.now(),
          }),
        );
      }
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
      const res = await fetch("/api/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userQuestion: userText,
          userName: userName.trim(),
          card: activeReadingCard!.displayName,
          followUp: true,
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
        const displayName = text.trim();
        setMessages((prev) => {
          const rest = prev.filter((m) => m.id !== typingId);
          return [
            ...rest,
            {
              id: newId(),
              role: "ai",
              content: `Gracias, ${displayName}.\n\nAhora sí...\nTómate un momento y dime,\n¿sobre qué te gustaría tener claridad hoy?`,
            },
          ];
        });
        setOnboardingPhase("await_clarity_question");
        setBusy(false);
      }, pauseBeforeTyping + typingVisible);
      return;
    }

    if (onboardingPhase === "await_clarity_question") {
      flushUserSend(text);
      setOnboardingPhase("after_onboarding");
      startRitualFlow(text);
      return;
    }

    if (onboardingPhase === "after_onboarding") {
      if (hasDrawnFirstCard) {
        flushUserSend(text);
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
      ? "Escribe tu nombre..."
      : "¿Sobre qué buscas claridad?";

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
          <div ref={messagesContentRef} className="space-y-5">
          {pastReadings.length > 0 && !showPreviousReadings ? (
            <div className="flex justify-center py-1">
              <button
                type="button"
                onClick={() => {
                  scrollContainerRef.current?.scrollTo({
                    top: 0,
                    behavior: "smooth",
                  });
                  setTimeout(() => {
                    setShowPreviousReadings(true);
                    setShowHistory(true);
                  }, PREVIOUS_READINGS_SCROLL_DELAY_MS);
                }}
                className="text-sm text-neutral-400 transition hover:text-neutral-200"
              >
                Lecturas anteriores ↓
              </button>
            </div>
          ) : null}
          {pastReadings.length > 0 && showPreviousReadings ? (
            <section
              ref={pastReadingsSectionRef}
              className="rounded-xl border border-white/10 bg-neutral-900/60 px-3 py-3"
              aria-labelledby="past-readings-heading"
            >
              <button
                type="button"
                id="past-readings-heading"
                aria-expanded={showHistory}
                aria-controls="past-readings-list"
                onClick={() => {
                  setShowPreviousReadings(true);
                  setShowHistory((prev) => !prev);
                }}
                className="text-sm text-neutral-400 transition hover:text-neutral-200"
              >
                Lecturas anteriores {showHistory ? "↑" : "↓"}
              </button>
              {showHistory ? (
                <div id="past-readings-list" className="mt-3 space-y-2">
                  <ul className="space-y-2">
                    {pastReadings.map((r, idx) => (
                      <li
                        key={`${r.timestamp}-${idx}`}
                        className="border-b border-white/5 pb-3 last:border-b-0 last:pb-0"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedReading(r)}
                          className="w-full rounded-lg px-0.5 py-2 text-left outline-none ring-white/20 transition hover:bg-white/5 focus-visible:ring-2"
                        >
                          <div>
                            <p className="line-clamp-2 text-sm font-medium text-neutral-100">
                              {r.question}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs text-neutral-500">
                              {r.reply}
                            </p>
                            <p className="mt-1 text-xs text-neutral-400">
                              {new Date(r.timestamp).toLocaleString("es", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {previousMessages.length > 0 ? (
                <div className="mt-4 space-y-5">
                  {previousMessages.map((m) => (
                    <div key={m.id}>
                      {m.role === "ai" ? (
                        <div className="mr-8 flex items-start justify-start gap-2.5">
                          <AiAvatar />
                          <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
                            {m.cardImageSrc ? (
                              <div className="mb-3 flex justify-center">
                                <img
                                  src={m.cardImageSrc}
                                  alt={m.cardImageAlt ?? ""}
                                  className="h-auto w-28 rounded-xl shadow-md"
                                />
                              </div>
                            ) : null}
                            <p
                              className={`mx-auto max-w-[520px] whitespace-pre-line leading-relaxed tracking-[0.01em] ${
                                m.isInterpretation ? "text-[16px]" : "text-[15px]"
                              }`}
                            >
                              {m.content}
                            </p>
                          </div>
                        </div>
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
              <div className="flex justify-center py-6">
                <button
                  type="button"
                  onClick={() => {
                    lastMessageRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "end",
                    });
                    setTimeout(() => {
                      setShowPreviousReadings(false);
                    }, PREVIOUS_READINGS_SCROLL_DELAY_MS);
                  }}
                  className="text-sm text-white/60 transition hover:text-white"
                >
                  ↑ Ver menos
                </button>
              </div>
            </section>
          ) : null}
          {currentMessages.map((m, index) => {
            const isLast = index === currentMessages.length - 1;
            return (
              <div
                key={m.id}
                ref={isLast ? lastMessageRef : undefined}
              >
                {m.role === "ai" ? (
                  <div className="mr-8 flex items-start justify-start gap-2.5">
                    <AiAvatar />
                    <div className="min-w-0 max-w-[90%] rounded-2xl bg-neutral-800 px-4 py-3 text-left text-neutral-100 ring-1 ring-white/10">
                      {m.cardImageSrc ? (
                        <div className="mb-3 flex justify-center">
                          <img
                            src={m.cardImageSrc}
                            alt={m.cardImageAlt ?? ""}
                            className="h-auto w-28 rounded-xl shadow-md"
                          />
                        </div>
                      ) : null}
                      <p
                        className={`mx-auto max-w-[520px] whitespace-pre-line leading-relaxed tracking-[0.01em] ${
                          m.isInterpretation ? "text-[16px]" : "text-[15px]"
                        }`}
                      >
                        {m.content}
                      </p>
                    </div>
                  </div>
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
          className="fixed bottom-0 left-0 right-0 z-20 border-t border-white/10 bg-black/80 px-4 pt-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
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
                onboardingPhase === "await_name" ? "name" : "off"
              }
              disabled={busy}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy}
              className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 disabled:opacity-50"
            >
              Enviar
            </button>
          </form>
        </div>
      </div>

      {selectedReading ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="saved-reading-title"
          onClick={() => setSelectedReading(null)}
        >
          <div
            className="relative z-10 max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-neutral-950 px-4 py-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="saved-reading-title"
                  className="text-sm font-semibold text-neutral-100"
                >
                  Lectura guardada
                </h2>
                <p className="mt-0.5 text-[11px] text-neutral-500">
                  {new Date(selectedReading.timestamp).toLocaleString("es", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReading(null)}
                className="shrink-0 rounded-lg px-2 py-1 text-sm text-neutral-400 transition hover:bg-white/10 hover:text-neutral-100"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              Tu pregunta
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-200">
              {selectedReading.question}
            </p>
            <MessageCardImagesGrid
              images={cardImagesFromApiCards(selectedReading.cards)}
            />
            <p className="mt-4 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              Respuesta
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-neutral-300">
              {selectedReading.reply}
            </p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
