import es from "@/messages/es.json";

/** Lingua attiva (solo ES per ora). */
export type ActiveLocale = "es";

export type SpanishMessages = typeof es;

/** Carica le traduzioni in spagnolo. */
export function getSpanishMessages(): SpanishMessages {
  return es;
}
