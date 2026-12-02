import { CHAT_CONFIG } from "./config";

/**
 * Cache jawaban FAQ di memori. Kunci: pertanyaan ternormalisasi + versi basis
 * pengetahuan. Hanya dipakai untuk pesan pertama sebuah sesi, supaya
 * pertanyaan lanjutan yang bergantung konteks tidak mendapat jawaban dari
 * percakapan lain.
 */

interface Entry {
  text: string;
  at: number;
}

const cache = new Map<string, Entry>();

export function normalizeQuestion(question: string): string {
  return question
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function key(question: string, knowledgeVersion: string): string {
  return `${knowledgeVersion}::${normalizeQuestion(question)}`;
}

export function getCachedAnswer(question: string, knowledgeVersion: string): string | null {
  const k = key(question, knowledgeVersion);
  const entry = cache.get(k);
  if (!entry) return null;
  if (Date.now() - entry.at > CHAT_CONFIG.faqCache.ttlMs) {
    cache.delete(k);
    return null;
  }
  return entry.text;
}

export function setCachedAnswer(question: string, knowledgeVersion: string, text: string) {
  if (cache.size >= CHAT_CONFIG.faqCache.maxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key(question, knowledgeVersion), { text, at: Date.now() });
}

export function clearFaqCache() {
  cache.clear();
}
