import { NextResponse } from "next/server";

import type { AppLocale } from "@/lib/i18n/config";
import { resolveIntroWelcomeLocale } from "@/lib/i18n/resolve-intro-welcome-locale";
import { buildIntroWelcomeSystemPrompt } from "@/lib/chat-endpoint/intro-welcome-prompt";
import { callOpenAIChat } from "@/lib/chat-endpoint/call-openai";

export const runtime = "nodejs";

const INTRO_WELCOME_MAX_TOKENS = 350;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const locale = resolveIntroWelcomeLocale(
    (body as { locale?: unknown }).locale,
    (body as { browserLanguage?: unknown }).browserLanguage,
    req.headers.get("accept-language"),
  );

  const systemPrompt = buildIntroWelcomeSystemPrompt(locale);
  const userPrompt =
    locale === "es"
      ? "Escribe el mensaje de bienvenida ahora."
      : locale === "it"
        ? "IMPORTANTE: l’output deve essere interamente in italiano, senza frasi in inglese. Scrivi ora il messaggio di benvenuto."
        : locale === "pt"
          ? "Escreve agora a mensagem de boas-vindas."
          : locale === "de"
            ? "Schreib jetzt die Willkommensnachricht."
            : locale === "fr"
              ? "Rédige maintenant le message de bienvenue."
              : "Write the welcome message now.";

  const ai = await callOpenAIChat({
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    maxTokens: INTRO_WELCOME_MAX_TOKENS,
    temperature: 0.65,
  });

  if (!ai.ok) {
    return NextResponse.json({ error: ai.error }, { status: ai.status });
  }

  return NextResponse.json({ reply: ai.content });
}
