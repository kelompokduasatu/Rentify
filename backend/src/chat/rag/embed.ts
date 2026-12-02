import { CHAT_CONFIG } from "../config";

/**
 * Embedding teks dengan `gemini-embedding-2` (768 dimensi) lewat endpoint
 * native Gemini `batchEmbedContents`. Mengembalikan `null` bila API key belum
 * diisi atau panggilan gagal; pemanggil lalu memakai full-text saja.
 */

const GEMINI_NATIVE_BASE = "https://generativelanguage.googleapis.com/v1beta/";
const BATCH_SIZE = 100;

export function isEmbeddingConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/** Vektor yang dipotong ke 768 dimensi perlu dinormalisasi ulang. */
export function normalize(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((acc, x) => acc + x * x, 0));
  return norm > 0 ? vector.map((x) => x / norm) : vector;
}

/** Literal pgvector, mis. `[0.1,0.2]`, untuk dipakai dengan `::vector`. */
export function toVectorLiteral(vector: number[]): string {
  return `[${vector.map((x) => (Number.isFinite(x) ? x : 0)).join(",")}]`;
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || texts.length === 0) return texts.length === 0 ? [] : null;

  const model = CHAT_CONFIG.embedding.model;
  const base = process.env.GEMINI_NATIVE_BASE_URL?.trim() || GEMINI_NATIVE_BASE;
  const out: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    try {
      const response = await fetch(new URL(`models/${model}:batchEmbedContents`, base), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          requests: batch.map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text }] },
            outputDimensionality: CHAT_CONFIG.embedding.dimensions,
          })),
        }),
        signal: AbortSignal.timeout(CHAT_CONFIG.embedding.timeoutMs),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        console.warn(`[chat/embed] Gemini embedding membalas HTTP ${response.status}.`);
        return null;
      }
      const data: { embeddings?: Array<{ values?: number[] }> } = await response.json();
      const vectors = data.embeddings?.map((e) => e.values ?? []) ?? [];
      if (
        vectors.length !== batch.length ||
        vectors.some((v) => v.length !== CHAT_CONFIG.embedding.dimensions)
      ) {
        console.warn("[chat/embed] Jumlah atau dimensi embedding tidak sesuai.");
        return null;
      }
      out.push(...vectors.map(normalize));
    } catch {
      console.warn("[chat/embed] Panggilan embedding gagal atau timeout.");
      return null;
    }
  }

  return out;
}

const queryCache = new Map<string, number[]>();
const QUERY_CACHE_MAX = 200;

/** Embedding satu kueri, di-cache di memori untuk menghemat kuota. */
export async function embedQuery(text: string): Promise<number[] | null> {
  const key = text.trim().toLowerCase();
  const cached = queryCache.get(key);
  if (cached) return cached;
  const result = await embedTexts([text]);
  const vector = result?.[0];
  if (!vector) return null;
  if (queryCache.size >= QUERY_CACHE_MAX) {
    const oldest = queryCache.keys().next().value;
    if (oldest !== undefined) queryCache.delete(oldest);
  }
  queryCache.set(key, vector);
  return vector;
}
