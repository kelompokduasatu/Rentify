import { z } from "zod/v4";
import { damageComparisonResponseSchema } from "../../lib/damageComparison";
import { createGeminiClient } from "../../lib/gemini";
import type { ComparePhotos } from "../evaluateDamageComparison";

const model = process.env.DAMAGE_GEMINI_MODEL?.trim();
if (!model) throw new Error("Tentukan DAMAGE_GEMINI_MODEL dengan ID model visi Gemini.");
const generateText = createGeminiClient(process.env.GEMINI_API_KEY);
const { $schema, ...responseJsonSchema } = z.toJSONSchema(damageComparisonResponseSchema, { target: "draft-7" });

export const comparePhotos: ComparePhotos = async ({ prompt, angle, checkIn, checkOut, signal }) => (
  generateText({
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
  })
);
