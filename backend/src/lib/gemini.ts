import { z } from "zod/v4";

type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

type GeminiRequest = {
  model: string;
  systemInstruction: string;
  parts: GeminiPart[];
  responseJsonSchema?: object;
  signal: AbortSignal;
};

const replySchema = z.object({
  candidates: z.array(z.object({
    finishReason: z.literal("STOP"),
    content: z.object({
      parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })),
    }),
  })).length(1),
});

export function createGeminiClient(apiKey: string | undefined) {
  const key = apiKey?.trim();
  if (!key) throw new Error("Tentukan GEMINI_API_KEY di lingkungan backend.");

  return async ({ model, systemInstruction, parts, responseJsonSchema, signal }: GeminiRequest) => {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(model)) {
      throw new Error("Gunakan ID model Gemini tanpa awalan models/.");
    }

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      redirect: "error",
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts }],
        ...(responseJsonSchema && {
          generationConfig: { responseMimeType: "application/json", responseJsonSchema },
        }),
      }),
    });
    if (!response.ok) throw new Error(`Gemini mengembalikan HTTP ${response.status}.`);

    const reply = replySchema.safeParse(await response.json());
    if (!reply.success) throw new Error("Gemini tidak menghasilkan respons lengkap.");
    const text = reply.data.candidates[0].content.parts.filter((part) => !part.thought)
      .map((part) => part.text).join("").trim();
    if (!text) throw new Error("Gemini tidak menghasilkan teks.");
    return text;
  };
}
