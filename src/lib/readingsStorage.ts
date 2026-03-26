/** Clave única en localStorage para el historial de lecturas. */
export const NORYA_READINGS_KEY = "norya_readings";

/** Clave persistente para el nombre del usuario (onboarding). */
export const NORYA_USER_NAME_KEY = "norya_user_name";

const MAX_STORED = 80;

export type StoredReadingCard = { name: string; position?: string };

export type StoredReading = {
  question: string;
  cards: StoredReadingCard[];
  reply: string;
  timestamp: number;
};

export function loadReadings(): StoredReading[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(NORYA_READINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredReading);
  } catch {
    return [];
  }
}

function isStoredReading(v: unknown): v is StoredReading {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.question === "string" &&
    typeof o.reply === "string" &&
    typeof o.timestamp === "number" &&
    Array.isArray(o.cards)
  );
}

/** Añade una lectura al inicio del array y persiste. Devuelve la lista actualizada. */
export function appendReading(reading: StoredReading): StoredReading[] {
  try {
    const prev = loadReadings();
    const next = [reading, ...prev].slice(0, MAX_STORED);
    localStorage.setItem(NORYA_READINGS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return loadReadings();
  }
}
