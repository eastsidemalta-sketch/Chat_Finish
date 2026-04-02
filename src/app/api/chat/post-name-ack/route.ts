import { NextResponse } from "next/server";

import type { AppLocale } from "@/lib/i18n/config";
import { FALLBACK_LOCALE, normalizeLocale } from "@/lib/i18n/config";
import { buildPostNameAckSystemPrompt } from "@/lib/chat-endpoint/post-name-ack-prompt";
import { callOpenAIChat } from "@/lib/chat-endpoint/call-openai";
import {
  POST_NAME_ACK_MIN_REPLY_CHARS,
  normalizePostNameAckReply,
  postNameAckContainsFirstName,
  postNameAckMisusesClientNameAsThirdParty,
} from "@/lib/chat-endpoint/sanitize-post-name-ack";
import { pickPostNameFallback } from "@/lib/i18n/dictionaries";

export const runtime = "nodejs";

const MAX_FIRST_NAME_LEN = 48;
/** Margine per 5–9 frasi / due paragrafi senza tagliare. */
const POST_NAME_ACK_MAX_TOKENS = 520;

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
    en: `Name as typed at first contact (use exactly, at least once to address them): ${raw}. Open toward what they carry in life—never frame "${raw}" as a third party (e.g. "bond with ${raw}" when ${raw} is the person writing). Vocative only.`,
    it: `Nome come digitato: ${raw}. Apriti verso ciò che vive. Vietato usare «${raw}» come terza persona (es. «legame con ${raw}» se ${raw} è chi scrive). Solo vocativo rivolto a chi scrive. Evita benvenuto/a e simili doppie.`,
    es: `Nombre exacto: ${raw}. Abre hacia su vida. Prohibido usar «${raw}» como tercero (p. ej. «vínculo con ${raw}» si ${raw} es quien escribe). Solo vocativo.`,
    pt: `Nome exatamente como digitado: ${raw}. Abre para o que a pessoa vive. Proibido usar «${raw}» como terceiro (ex.: «ligação com ${raw}» se ${raw} é quem escreve). Só vocativo.`,
    de: `Name genau wie beim ersten Kontakt eingegeben: ${raw}. Öffne zu dem, was die Person trägt. Verboten: „${raw}“ als Dritten zu behandeln (z. B. „Beziehung mit ${raw}“, wenn ${raw} die schreibende Person ist). Nur Anrede.`,
    fr: `Nom exactement tel que saisi : ${raw}. Ouvre vers ce que la personne vit. Interdit d’utiliser « ${raw} » comme tiers (ex. « lien avec ${raw} » si ${raw} est celui/celle qui écrit). Vocatif uniquement.`,
  };
  const userPrompt = userPromptByLocale[locale] ?? userPromptByLocale.en;

  const ai = await callOpenAIChat({
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    maxTokens: POST_NAME_ACK_MAX_TOKENS,
    temperature: 0.45,
  });

  if (!ai.ok) {
    return NextResponse.json({ error: ai.error }, { status: ai.status });
  }

  const normalized = normalizePostNameAckReply(ai.content);
  const useModel =
    normalized.length >= POST_NAME_ACK_MIN_REPLY_CHARS &&
    postNameAckContainsFirstName(normalized, raw) &&
    !postNameAckMisusesClientNameAsThirdParty(normalized, raw);
  const reply = useModel ? normalized : pickPostNameFallback(locale, raw);

  return NextResponse.json({ reply });
}
