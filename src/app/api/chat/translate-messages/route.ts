import { NextResponse } from "next/server";

import { callOpenAIChat } from "@/lib/chat-endpoint/call-openai";
import type { AppLocale } from "@/lib/i18n/config";
import { isAppLocale } from "@/lib/i18n/config";

const LOCALE_NAMES: Record<AppLocale, string> = {
  en: "English",
  it: "Italian",
  es: "Spanish",
  pt: "Portuguese (Brazil)",
  de: "German",
  fr: "French",
};

function extractJsonObject(raw: string): string {
  const t = raw.trim();
  if (t.startsWith("```")) {
    return t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/u, "").trim();
  }
  return t;
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    items?: { id: string; content: string }[];
    targetLocale?: string;
    sourceLocale?: string;
  };

  const items = body.items;
  const targetLocale = body.targetLocale;
  const sourceLocale = body.sourceLocale;

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    typeof targetLocale !== "string" ||
    typeof sourceLocale !== "string" ||
    !isAppLocale(targetLocale) ||
    !isAppLocale(sourceLocale)
  ) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  if (items.length > 60) {
    return NextResponse.json({ error: "too many messages" }, { status: 400 });
  }

  if (
    items.some(
      (i) =>
        !i ||
        typeof i.id !== "string" ||
        typeof i.content !== "string" ||
        i.content.length > 12000,
    )
  ) {
    return NextResponse.json({ error: "invalid items" }, { status: 400 });
  }

  if (targetLocale === sourceLocale) {
    return NextResponse.json({
      translations: items.map((i) => ({ id: i.id, content: i.content })),
    });
  }

  const sourceName = LOCALE_NAMES[sourceLocale as AppLocale];
  const targetName = LOCALE_NAMES[targetLocale as AppLocale];

  const systemPrompt = `You translate chat messages for a tarot reading app. Translate from ${sourceName} to ${targetName}. Preserve line breaks, paragraph structure, emoji, and emotional tone. Do not add explanations or notes. Output ONLY a valid JSON object with exactly this shape: {"translations":[{"id":"string","content":"string"},...]}. The "id" values must match the input exactly; "content" is the translated text. Same number of items and order as the input array.`;

  const userPayload = JSON.stringify(items);

  const result = await callOpenAIChat({
    systemPrompt,
    messages: [
      {
        role: "user",
        content: `Translate each object in this JSON array (field "content" only). Input:\n${userPayload}`,
      },
    ],
    maxTokens: 12000,
    temperature: 0.15,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  let parsed: { translations?: { id: string; content: string }[] };
  try {
    parsed = JSON.parse(extractJsonObject(result.content)) as typeof parsed;
  } catch {
    return NextResponse.json(
      { error: "invalid JSON from model" },
      { status: 502 },
    );
  }

  const translations = parsed.translations;
  if (!Array.isArray(translations)) {
    return NextResponse.json(
      { error: "invalid translation shape" },
      { status: 502 },
    );
  }

  const byId = new Map(
    translations
      .filter(
        (t): t is { id: string; content: string } =>
          !!t &&
          typeof t === "object" &&
          typeof t.id === "string" &&
          typeof t.content === "string",
      )
      .map((t) => [t.id, t.content] as const),
  );

  const out = items.map((i) => {
    const c = byId.get(i.id);
    if (typeof c === "string" && c.trim()) return { id: i.id, content: c };
    return { id: i.id, content: i.content };
  });

  return NextResponse.json({ translations: out });
}
