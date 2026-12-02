import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { CHAT_CONFIG } from "../config";
import { embedQuery, toVectorLiteral } from "./embed";

export interface RetrievedChunk {
  id: string;
  source: string;
  title: string;
  heading: string;
  content: string;
}

export const KNOWLEDGE_TOPICS = [
  "akun",
  "sewa",
  "pembayaran",
  "pembatalan",
  "ulasan",
  "host",
  "umum",
] as const;
export type KnowledgeTopic = (typeof KNOWLEDGE_TOPICS)[number];

// Kata umum yang membuat kueri OR full-text terlalu lebar.
const STOPWORDS = new Set(
  (
    "apa apakah ada adalah aja aku anda bagaimana bagaimanakah begitu bisa bisakah boleh cara " +
    "dan dari dengan di dong gimana gak ga harus ini itu jadi jika juga kak kalau kalo kami " +
    "kamu ke kenapa ko kok lagi mau mana nya pada saja saya sih sudah tidak tolong untuk " +
    "yang ya yg the a is to how what rentify"
  ).split(/\s+/)
);

/** Kata kunci untuk kueri OR full-text: tanpa stopword dan tanda baca. */
export function buildFullTextQuery(query: string): string {
  const words = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return Array.from(new Set(words)).slice(0, 12).join(" or ");
}

/** Reciprocal Rank Fusion: skor = Σ 1 / (k + rank). Fungsi murni. */
export function reciprocalRankFusion(lists: string[][], k = CHAT_CONFIG.rag.rrfK): string[] {
  const scores = new Map<string, number>();
  for (const list of lists) {
    list.forEach((id, index) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1));
    });
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

function sourceFilter(topic?: KnowledgeTopic): Prisma.Sql {
  return topic && topic !== "umum"
    ? Prisma.sql`AND source = ${`${topic}.md`}`
    : Prisma.empty;
}

async function vectorSearch(
  query: string,
  topic?: KnowledgeTopic
): Promise<{ id: string; sim: number }[]> {
  const vector = await embedQuery(query);
  if (!vector) return [];
  try {
    return await prisma.$queryRaw<{ id: string; sim: number }[]>`
      SELECT id, (1 - (embedding <=> ${toVectorLiteral(vector)}::vector))::float8 AS sim
      FROM knowledge_chunks
      WHERE embedding IS NOT NULL ${sourceFilter(topic)}
      ORDER BY embedding <=> ${toVectorLiteral(vector)}::vector
      LIMIT ${CHAT_CONFIG.rag.candidatesPerMethod}
    `;
  } catch {
    // Ekstensi vector belum aktif atau kolom belum terisi: full-text saja.
    return [];
  }
}

async function fullTextSearch(
  query: string,
  topic?: KnowledgeTopic
): Promise<{ id: string; rank: number }[]> {
  const ftq = buildFullTextQuery(query);
  if (!ftq) return [];
  return prisma.$queryRaw<{ id: string; rank: number }[]>`
    SELECT id, ts_rank_cd(tsv, q)::float8 AS rank
    FROM knowledge_chunks, websearch_to_tsquery('indonesian', ${ftq}) q
    WHERE tsv @@ q ${sourceFilter(topic)}
    ORDER BY rank DESC
    LIMIT ${CHAT_CONFIG.rag.candidatesPerMethod}
  `;
}

/**
 * Retrieval gabungan: 10 teratas cosine + 10 teratas full-text `indonesian`,
 * digabung dengan RRF (k = 60), diambil `topK`. Hasil vektor di bawah ambang
 * dibuang; bila full-text juga kosong, hasilnya kosong.
 */
export async function retrieveKnowledge(
  query: string,
  options: { topK: number; topic?: KnowledgeTopic }
): Promise<RetrievedChunk[]> {
  const [vec, fts] = await Promise.all([
    vectorSearch(query, options.topic),
    fullTextSearch(query, options.topic),
  ]);

  const vecIds = vec.filter((r) => r.sim >= CHAT_CONFIG.rag.minCosine).map((r) => r.id);
  const ftsIds = fts.map((r) => r.id);
  if (vecIds.length === 0 && ftsIds.length === 0) return [];

  const fused = reciprocalRankFusion([vecIds, ftsIds]).slice(0, options.topK);
  const rows = await prisma.knowledgeChunk.findMany({
    where: { id: { in: fused } },
    select: { id: true, source: true, title: true, heading: true, content: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return fused.map((id) => byId.get(id)).filter((r): r is RetrievedChunk => Boolean(r));
}

/**
 * Diagnosis retrieval untuk `npm run eval`: cosine terbaik dan jumlah hasil
 * full-text, dipakai untuk menetapkan ambang RAG_MIN_COSINE dari golden set.
 */
export async function debugRetrieval(query: string) {
  const [vec, fts] = await Promise.all([vectorSearch(query), fullTextSearch(query)]);
  const top = vec[0];
  let topSource: string | null = null;
  if (top) {
    const row = await prisma.knowledgeChunk.findUnique({ where: { id: top.id }, select: { source: true } });
    topSource = row?.source ?? null;
  }
  return { bestCosine: top?.sim ?? null, bestCosineSource: topSource, fullTextHits: fts.length };
}

let versionCache: { value: string; at: number } | null = null;

/** Versi basis pengetahuan (hash gabungan), bagian dari kunci cache FAQ. */
export async function getKnowledgeVersion(): Promise<string> {
  if (versionCache && Date.now() - versionCache.at < 60_000) return versionCache.value;
  const rows = await prisma.$queryRaw<{ v: string | null }[]>`
    SELECT md5(string_agg("contentHash", ',' ORDER BY source, heading, "chunkIndex")) AS v
    FROM knowledge_chunks
  `;
  const value = rows[0]?.v ?? "kosong";
  versionCache = { value, at: Date.now() };
  return value;
}

export function invalidateKnowledgeVersion() {
  versionCache = null;
}
