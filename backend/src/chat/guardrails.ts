import { createHash, randomBytes } from "node:crypto";
import { CHAT_CONFIG } from "./config";

/**
 * Pengaman chatbot: masking data pribadi, batas laju di memori, kuota harian
 * global, dan token sesi anonim.
 */

// Urutan penting: email dan telepon lebih dulu, lalu NIK (tepat 16 digit
// berurutan), lalu nomor kartu (13-19 digit, boleh dipisah spasi/strip).
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?<![\d+])(?:\+62[\s-]?|62[\s-]?|0)8\d(?:[\s-]?\d){6,11}(?!\d)/g;
const NIK_RE = /(?<!\d)\d{16}(?!\d)/g;
const CARD_RE = /(?<!\d)\d(?:[\s-]?\d){12,18}(?!\d)/g;

/** Mengganti NIK, nomor kartu, email, dan telepon dengan penanda. */
export function maskPersonalData(text: string): string {
  return text
    .replace(EMAIL_RE, "[EMAIL]")
    .replace(PHONE_RE, "[TELEPON]")
    .replace(NIK_RE, "[NIK]")
    .replace(CARD_RE, "[KARTU]");
}

interface WindowLimit {
  windowMs: number;
  max: number;
}

/** Batas laju sliding window di memori proses (satu instance backend). */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  /** Mencatat hit bila masih di bawah semua batas; `false` bila melewati. */
  consume(key: string, limits: WindowLimit[], now = Date.now()): boolean {
    const longest = Math.max(...limits.map((l) => l.windowMs));
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < longest);
    for (const limit of limits) {
      const count = list.filter((t) => now - t < limit.windowMs).length;
      if (count >= limit.max) {
        this.hits.set(key, list);
        return false;
      }
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 10_000) this.prune(longest, now);
    return true;
  }

  private prune(windowMs: number, now: number) {
    for (const [key, list] of this.hits) {
      if (list.every((t) => now - t >= windowMs)) this.hits.delete(key);
    }
  }

  reset() {
    this.hits.clear();
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const chatRateLimiter = new RateLimiter();

/** Login: 5/menit dan 20/jam per pengguna. Anonim: 10/jam per IP. */
export function consumeChatRateLimit(identity: { userId?: string | null; ip: string }): boolean {
  const { userPerMinute, userPerHour, anonPerHourPerIp } = CHAT_CONFIG.rateLimit;
  if (identity.userId) {
    return chatRateLimiter.consume(`user:${identity.userId}`, [
      { windowMs: MINUTE, max: userPerMinute },
      { windowMs: HOUR, max: userPerHour },
    ]);
  }
  return chatRateLimiter.consume(`ip:${identity.ip}`, [{ windowMs: HOUR, max: anonPerHourPerIp }]);
}

let quotaDay = "";
let quotaUsed = 0;

/** Kuota global pesan per hari (semua pengguna), untuk melindungi kuota LLM gratis. */
export function consumeDailyQuota(now = new Date()): boolean {
  const day = now.toISOString().slice(0, 10);
  if (day !== quotaDay) {
    quotaDay = day;
    quotaUsed = 0;
  }
  if (quotaUsed >= CHAT_CONFIG.dailyMessageLimit) return false;
  quotaUsed++;
  return true;
}

export function resetDailyQuota() {
  quotaDay = "";
  quotaUsed = 0;
}

export function createAnonToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashAnonToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Kepemilikan sesi: sesi milik pengguna login hanya bisa dilanjutkan pemiliknya;
 * sesi anonim hanya oleh pemegang cookie yang hash-nya cocok.
 */
export function canAccessSession(
  session: { userId: string | null; anonTokenHash: string | null },
  requester: { userId?: string | null; anonTokenHash?: string | null }
): boolean {
  if (session.userId) return session.userId === requester.userId;
  return Boolean(
    session.anonTokenHash &&
      requester.anonTokenHash &&
      session.anonTokenHash === requester.anonTokenHash
  );
}
