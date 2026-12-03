/**
 * Validator keluaran: angka Rupiah di jawaban harus berasal dari data tool
 * giliran ini (harga, total, budget) atau dari pesan pengguna sendiri.
 */

const MULTIPLIERS: Record<string, number> = {
  rb: 1_000,
  ribu: 1_000,
  k: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
};

function parseNumber(raw: string, unit: string | undefined): number | null {
  const mult = unit ? MULTIPLIERS[unit.toLowerCase()] ?? 1 : 1;
  let digits = raw;
  if (mult === 1) {
    // "350.000" atau "350,000" -> 350000
    digits = raw.replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(/,\d{1,2}$/, "");
  } else {
    // "1,2 juta" atau "1.5jt" -> 1.2 / 1.5
    digits = raw.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
  }
  const value = Number(digits);
  return Number.isFinite(value) ? Math.round(value * mult) : null;
}

/** Semua nominal Rupiah dalam teks: "Rp350.000", "Rp 1,2 juta", "700 ribu", "700rb". */
export function extractRupiahAmounts(text: string): number[] {
  const out: number[] = [];
  const withRp = /Rp\.?\s?(\d+(?:[.,]\d+)*)(?:\s?(rb|ribu|k|jt|juta)\b)?/gi;
  const withUnit = /(?<![\w.,])(\d+(?:[.,]\d+)?)\s?(rb|ribu|jt|juta)\b/gi;

  const covered: [number, number][] = [];
  for (const m of text.matchAll(withRp)) {
    const n = parseNumber(m[1], m[2]);
    if (n !== null) out.push(n);
    covered.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  for (const m of text.matchAll(withUnit)) {
    const start = m.index ?? 0;
    if (covered.some(([a, b]) => start >= a && start < b)) continue;
    const n = parseNumber(m[1], m[2]);
    if (n !== null) out.push(n);
  }
  return out;
}

/** Nominal di jawaban yang tidak ada di daftar angka sah. */
export function findUnsupportedAmounts(text: string, allowed: ReadonlySet<number>): number[] {
  return extractRupiahAmounts(text).filter((n) => !allowed.has(n));
}

const SAFE_NOTE =
  "Saya hanya menyebut angka yang ada di data Rentify. Harga kendaraan bisa kamu cek di kartu atau halaman detailnya.";

/**
 * Membuang kalimat yang memuat nominal tidak sah. Bila tidak ada yang tersisa,
 * mengembalikan kalimat aman tanpa angka.
 */
export function stripUnsupportedAmounts(text: string, allowed: ReadonlySet<number>): string {
  const lines = text.split("\n");
  const kept: string[] = [];
  for (const line of lines) {
    const sentences = line.split(/(?<=[.!?])\s+(?=[A-Z0-9*\-"(])/);
    const ok = sentences.filter((s) => findUnsupportedAmounts(s, allowed).length === 0);
    if (ok.length > 0 || line.trim() === "") kept.push(ok.join(" "));
  }
  const result = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return result ? `${result}\n\n${SAFE_NOTE}` : SAFE_NOTE;
}

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;

/**
 * Membersihkan jawaban LLM menjadi teks biasa untuk widget: buang karakter
 * tak terlihat, huruf tebal/miring markdown, judul, dan baris pemisah tabel.
 */
export function toPlainText(text: string): string {
  return text
    .replace(ZERO_WIDTH, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Jawaban rusak: terlalu sedikit huruf, atau berisi keluhan model sendiri
 * ("Oops", "Sorry…"). gpt-oss kadang mengeluarkan teks seperti ini.
 */
export function looksDegenerate(text: string): boolean {
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  if (letters < 15) return true;
  if (letters / Math.max(1, text.length) < 0.5) return true;
  return /\b(oops|sorry…)/i.test(text) && letters < 80;
}
