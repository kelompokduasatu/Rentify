import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../../lib/prisma";
import { CHAT_CONFIG } from "../config";
import { chunkMarkdown, type KnowledgeChunkInput } from "./chunk";
import { embedTexts, isEmbeddingConfigured, toVectorLiteral } from "./embed";

/**
 * `npm run ingest`: knowledge/*.md -> potongan per heading `##` -> embedding
 * -> upsert ke `knowledge_chunks`. Hanya potongan yang hash-nya berubah (atau
 * belum punya embedding) yang di-embed ulang. Kolom `tsv` selalu diisi ulang.
 */

// src/chat/rag dan dist/chat/rag sama-sama tiga tingkat di bawah backend/.
const KNOWLEDGE_DIR = path.resolve(__dirname, "../../../knowledge");

function embeddingText(c: KnowledgeChunkInput): string {
  return `${c.title} — ${c.heading}\n${c.content}`;
}

export async function ingestKnowledge(dir = KNOWLEDGE_DIR) {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
  const chunks: KnowledgeChunkInput[] = [];
  for (const file of files) {
    chunks.push(...chunkMarkdown(file, await readFile(path.join(dir, file), "utf8")));
  }

  const model = CHAT_CONFIG.embedding.model;
  const existing = await prisma.$queryRaw<
    { id: string; source: string; heading: string; chunkIndex: number; contentHash: string; embeddingModel: string; has: boolean }[]
  >`
    SELECT id, source, heading, "chunkIndex", "contentHash", "embeddingModel",
           (embedding IS NOT NULL) AS has
    FROM knowledge_chunks
  `;
  const key = (c: { source: string; heading: string; chunkIndex: number }) =>
    `${c.source}\u0000${c.heading}\u0000${c.chunkIndex}`;
  const byKey = new Map(existing.map((e) => [key(e), e]));

  const ids: string[] = [];
  const needEmbedding: { id: string; chunk: KnowledgeChunkInput }[] = [];
  let changed = 0;

  for (const c of chunks) {
    const prev = byKey.get(key(c));
    const same = prev && prev.contentHash === c.contentHash;
    const row = await prisma.knowledgeChunk.upsert({
      where: { source_heading_chunkIndex: { source: c.source, heading: c.heading, chunkIndex: c.chunkIndex } },
      create: { ...c, embeddingModel: model },
      update: same ? {} : { title: c.title, content: c.content, contentHash: c.contentHash, embeddingModel: model },
      select: { id: true },
    });
    ids.push(row.id);
    if (!same) changed++;
    if (!same || !prev?.has || prev.embeddingModel !== model) {
      needEmbedding.push({ id: row.id, chunk: c });
    }
    await prisma.$executeRaw`
      UPDATE knowledge_chunks
      SET tsv = setweight(to_tsvector('indonesian', title || ' ' || heading), 'A')
             || setweight(to_tsvector('indonesian', content), 'B')
      WHERE id = ${row.id}
    `;
  }

  const removed = await prisma.knowledgeChunk.deleteMany({ where: { id: { notIn: ids } } });

  let embedded = 0;
  let embeddingNote = "";
  if (needEmbedding.length > 0) {
    if (!isEmbeddingConfigured()) {
      embeddingNote = "GEMINI_API_KEY kosong: embedding dilewati, retrieval memakai full-text saja.";
    } else {
      const vectors = await embedTexts(needEmbedding.map((n) => embeddingText(n.chunk)));
      if (!vectors) {
        embeddingNote = "Embedding gagal: retrieval memakai full-text saja sampai ingest diulang.";
      } else {
        try {
          for (const [i, n] of needEmbedding.entries()) {
            await prisma.$executeRaw`
              UPDATE knowledge_chunks
              SET embedding = ${toVectorLiteral(vectors[i])}::vector, "embeddingModel" = ${model}
              WHERE id = ${n.id}
            `;
            embedded++;
          }
        } catch {
          embeddingNote = "Kolom embedding tidak bisa diisi (ekstensi vector belum aktif?): full-text saja.";
        }
      }
    }
  }

  return {
    files: files.length,
    chunks: chunks.length,
    changed,
    removed: removed.count,
    embedded,
    embeddingNote,
  };
}

if (require.main === module) {
  ingestKnowledge()
    .then((r) => {
      console.log(
        `Ingest selesai: ${r.files} berkas, ${r.chunks} potongan, ${r.changed} berubah, ` +
          `${r.removed} dihapus, ${r.embedded} di-embed.`
      );
      if (r.embeddingNote) console.warn(r.embeddingNote);
    })
    .catch((error) => {
      console.error("Ingest gagal:", error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
