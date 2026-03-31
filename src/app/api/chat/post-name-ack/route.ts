import { NextResponse } from "next/server";

import type { AppLocale } from "@/lib/i18n/config";
import { FALLBACK_LOCALE, normalizeLocale } from "@/lib/i18n/config";
import { buildPostNameAckSystemPrompt } from "@/lib/chat-endpoint/post-name-ack-prompt";
import { callOpenAIChat } from "@/lib/chat-endpoint/call-openai";

export const runtime = "nodejs";

const MAX_FIRST_NAME_LEN = 48;
/** Risposta breve: stesso ordine di grandezza degli esempi di stile. */
const POST_NAME_ACK_MAX_TOKENS = 400;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const raw =
    typeof (body as { firstName?: unknown }).firstName === "string"
      ? (body as { firstName: string }).firstName.trim()
      : "";
  if (!raw || raw.length > MAX_FIRST_NAME_LEN) {
    return NextResponse.json({ error: "firstName required" }, { status: 400 });
  }

  const localeRaw = (body as { locale?: unknown }).locale;
  const locale: AppLocale =
    typeof localeRaw === "string" ? normalizeLocale(localeRaw) : FALLBACK_LOCALE;

  const systemPrompt = buildPostNameAckSystemPrompt(locale);
  const userPromptByLocale: Record<AppLocale, string> = {
    en: `The user wrote their name. Use ONLY this text as the first name for the first line (with ellipsis): ${raw}`,
    it: `L'utente ha scritto il nome. Usa SOLO questo testo come nome per la prima riga (con puntini di sospensione): ${raw}`,
    es: `El usuario escribió su nombre. Usa SOLO este texto como primer nombre para la primera línea (con puntos suspensivos): ${raw}`,
  };
  const userPrompt = userPromptByLocale[locale] ?? userPromptByLocale.en;

  const ai = await callOpenAIChat({
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    maxTokens: POST_NAME_ACK_MAX_TOKENS,
  });

  if (!ai.ok) {
    return NextResponse.json({ error: ai.error }, { status: ai.status });
  }

  return NextResponse.json({ reply: ai.content });
}
