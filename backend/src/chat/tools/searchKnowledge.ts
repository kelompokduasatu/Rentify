import {
  KNOWLEDGE_TOPICS,
  retrieveKnowledge,
  type KnowledgeTopic,
} from "../rag/retrieve";
import type { LlmToolSchema, TurnContext } from "../types";

export const searchKnowledgeSchema: LlmToolSchema = {
  type: "function",
  function: {
    name: "search_knowledge",
    description:
      "Cari potongan kebijakan dan proses Rentify (akun, sewa, pembayaran, pembatalan, ulasan, host). " +
      "Wajib dipakai sebelum menjawab pertanyaan syarat, proses, atau kebijakan.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Pertanyaan atau kata kunci dalam bahasa baku, mis. \"cara membatalkan pemesanan\".",
        },
        topic: { type: "string", enum: [...KNOWLEDGE_TOPICS] },
      },
      required: ["query"],
    },
  },
};

export async function executeSearchKnowledge(
  args: { query?: unknown; topic?: unknown },
  ctx: TurnContext
): Promise<Record<string, unknown>> {
  const query = typeof args.query === "string" ? args.query.trim().slice(0, 300) : "";
  if (!query) return { error: "Argumen query wajib diisi." };

  const topic = KNOWLEDGE_TOPICS.includes(args.topic as KnowledgeTopic)
    ? (args.topic as KnowledgeTopic)
    : undefined;

  ctx.usedKnowledgeTool = true;
  let results = await retrieveKnowledge(query, { topK: ctx.options.ragTopK, topic });
  // Topik dari LLM bisa salah tebak; ulangi tanpa filter topik.
  if (results.length === 0 && topic && topic !== "umum") {
    results = await retrieveKnowledge(query, { topK: ctx.options.ragTopK });
  }

  if (results.length === 0) {
    return {
      hasil: [],
      catatan: "Tidak ada potongan yang relevan. Katakan kamu belum punya informasinya; jangan menebak.",
    };
  }

  return {
    hasil: results.map((r) => ({
      sumber: r.source,
      bagian: `${r.title} — ${r.heading}`,
      isi: r.content,
    })),
  };
}
