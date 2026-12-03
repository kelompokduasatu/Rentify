import { z } from "zod/v4";
import { damageComparisonSchema } from "../../lib/damageComparison";
import type { ComparePhotos } from "../evaluateDamageComparison";

const model = process.env.DAMAGE_OLLAMA_MODEL?.trim();
if (!model) throw new Error("Tentukan DAMAGE_OLLAMA_MODEL dengan nama model visi lokal.");

const origin = new URL(process.env.DAMAGE_OLLAMA_URL ?? "http://127.0.0.1:11434");
const loopbackHosts = ["127.0.0.1", "localhost", "[::1]"];
if (
  !loopbackHosts.includes(origin.hostname) ||
  !["http:", "https:"].includes(origin.protocol) ||
  origin.username ||
  origin.password
) {
  throw new Error("DAMAGE_OLLAMA_URL harus menunjuk ke Ollama pada komputer ini.");
}

const replySchema = z.object({
  done: z.literal(true),
  message: z.object({ content: z.string().trim().min(1) }),
});
const responseFormat = z.toJSONSchema(damageComparisonSchema, { target: "draft-7" });

export const comparePhotos: ComparePhotos = async ({ prompt, angle, checkIn, checkOut, signal }) => {
  const response = await fetch(new URL("/api/chat", origin), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    signal,
    body: JSON.stringify({
      model,
      stream: false,
      format: responseFormat,
      options: { temperature: 0 },
      messages: [
        { role: "system", content: prompt },
        {
          role: "user",
          content: `Sudut: ${angle}. Gambar pertama adalah CHECK_IN. Gambar kedua adalah CHECK_OUT.`,
          images: [checkIn.data.toString("base64"), checkOut.data.toString("base64")],
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`Ollama mengembalikan HTTP ${response.status}.`);
  return replySchema.parse(await response.json()).message.content;
};
