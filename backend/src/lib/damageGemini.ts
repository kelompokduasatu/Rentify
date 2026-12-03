import { z } from "zod/v4";
import { damageComparisonResponseSchema, type DamageComparison } from "./damageComparison";
import { createGeminiClient } from "./gemini";

type Photo = { mimeType: string; data: Buffer };
const { $schema, ...responseJsonSchema } = z.toJSONSchema(damageComparisonResponseSchema, { target: "draft-7" });

export function createGeminiPhotoComparer(apiKey: string | undefined, model: string) {
  const generateText = createGeminiClient(apiKey);
  return ({ prompt, angle, checkIn, checkOut, signal }: {
    prompt: string;
    angle: DamageComparison["angle"];
    checkIn: Photo;
    checkOut: Photo;
    signal: AbortSignal;
  }) => generateText({
    model,
    systemInstruction: prompt,
    responseJsonSchema,
    signal,
    parts: [
      { text: `Sudut: ${angle}. Foto berikut berlabel CHECK_IN.` },
      { inlineData: { mimeType: checkIn.mimeType, data: checkIn.data.toString("base64") } },
      { text: "Foto berikut berlabel CHECK_OUT." },
      { inlineData: { mimeType: checkOut.mimeType, data: checkOut.data.toString("base64") } },
    ],
  });
}
