type ChatRole = "user" | "assistant" | "system";

export type OpenAIChatMessage = { role: ChatRole; content: string };

export async function callOpenAIChat(params: {
  systemPrompt: string;
  messages: OpenAIChatMessage[];
  maxTokens?: number;
  /** Default 0.75. Lower for stricter instruction-following (e.g. post-name ack). */
  temperature?: number;
}): Promise<{ ok: true; content: string } | { ok: false; status: number; error: string }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: "Server misconfigured: OPENAI_API_KEY",
    };
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: params.systemPrompt },
        ...params.messages.map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
        })),
      ],
      max_tokens: params.maxTokens ?? 1200,
      temperature: params.temperature ?? 0.75,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    return {
      ok: false,
      status: 502,
      error: `OpenAI request failed: ${response.status} ${errText.slice(0, 200)}`,
    };
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    return { ok: false, status: 502, error: "Empty reply from OpenAI" };
  }

  return { ok: true, content };
}
