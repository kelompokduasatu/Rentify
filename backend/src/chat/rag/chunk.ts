import { createHash } from "node:crypto";
import { CHAT_CONFIG } from "../config";

export interface KnowledgeChunkInput {
  source: string;
  title: string;
  heading: string;
  chunkIndex: number;
  content: string;
  contentHash: string;
}

/** Perkiraan token kasar (±4 karakter per token) tanpa tokenizer. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function hashContent(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\u0000")).digest("hex");
}

/** Potong teks panjang menjadi jendela ±maxTokens dengan overlap ±overlapTokens. */
function splitLongSection(text: string): string[] {
  const { chunkMaxTokens, chunkOverlapTokens } = CHAT_CONFIG.rag;
  if (estimateTokens(text) <= chunkMaxTokens) return [text];

  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  const pushCurrent = () => {
    if (current.trim()) chunks.push(current.trim());
  };

  for (const para of paragraphs) {
    const candidate = current ? `${current}\n\n${para}` : para;
    if (estimateTokens(candidate) <= chunkMaxTokens) {
      current = candidate;
      continue;
    }
    pushCurrent();
    const overlapChars = chunkOverlapTokens * 4;
    const tail = current.length > overlapChars ? current.slice(-overlapChars) : current;
    const tailStart = tail.indexOf(" ");
    const overlap = tail && tailStart >= 0 ? tail.slice(tailStart + 1) : tail;

    if (estimateTokens(para) > chunkMaxTokens) {
      // Paragraf tunggal yang sangat panjang dipotong per kata.
      const words = para.split(/\s+/);
      let buf = overlap;
      for (const w of words) {
        const next = buf ? `${buf} ${w}` : w;
        if (estimateTokens(next) > chunkMaxTokens) {
          chunks.push(buf.trim());
          buf = buf.slice(-overlapChars) + " " + w;
        } else {
          buf = next;
        }
      }
      current = buf;
    } else {
      current = overlap ? `${overlap}\n\n${para}` : para;
    }
  }
  pushCurrent();
  return chunks;
}

/**
 * Memecah satu berkas Markdown basis pengetahuan per heading `##`.
 * Teks sebelum heading `##` pertama menjadi bagian "Ringkasan".
 */
export function chunkMarkdown(source: string, markdown: string): KnowledgeChunkInput[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let title = source.replace(/\.md$/, "");
  const sections: { heading: string; lines: string[] }[] = [];
  let current: { heading: string; lines: string[] } = { heading: "Ringkasan", lines: [] };

  for (const line of lines) {
    const h1 = /^#\s+(.+)$/.exec(line);
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h1 && !h2) {
      title = h1[1].trim();
      continue;
    }
    if (h2) {
      sections.push(current);
      current = { heading: h2[1].trim(), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  sections.push(current);

  const out: KnowledgeChunkInput[] = [];
  for (const section of sections) {
    const text = section.lines.join("\n").trim();
    if (!text) continue;
    splitLongSection(text).forEach((content, chunkIndex) => {
      out.push({
        source,
        title,
        heading: section.heading,
        chunkIndex,
        content,
        contentHash: hashContent(title, section.heading, content),
      });
    });
  }
  return out;
}
