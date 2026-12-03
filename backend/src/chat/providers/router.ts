import {
  CHAT_CONFIG,
  getProviderConfigs,
  type ProviderConfig,
  type ProviderName,
} from "../config";

/**
 * Router penyedia LLM: urutan bawaan Gemini, Groq, OpenRouter (bisa diubah
 * lewat LLM_PROVIDER_ORDER). Penyedia yang gagal (5xx, timeout, key ditolak)
 * dilewati 60 detik; yang membalas 429 dilewati selama header retry-after.
 * Penghitung request harian per model dipakai untuk mengalihkan model
 * rekomendasi ke model ringan saat kuotanya hampir habis.
 *
 * Semua state disimpan di memori proses: cukup untuk satu instance backend.
 */

const openUntil = new Map<ProviderName, number>();
const dailyUsage = new Map<string, number>();
let usageDay = "";

function todayKey(now = new Date()): string {
  // Kuota Gemini direset tengah malam waktu Pasifik; dibulatkan ke hari UTC
  // supaya sederhana dan sedikit lebih konservatif.
  return now.toISOString().slice(0, 10);
}

function resetUsageIfNewDay(now = new Date()) {
  const key = todayKey(now);
  if (key !== usageDay) {
    usageDay = key;
    dailyUsage.clear();
  }
}

/** Penyedia yang punya API key dan tidak sedang di-skip circuit breaker. */
export function getAvailableProviders(now = Date.now()): ProviderConfig[] {
  return getProviderConfigs().filter(
    (p) => p.apiKey && (openUntil.get(p.name) ?? 0) <= now
  );
}

/** Ada minimal satu penyedia yang dikonfigurasi (tanpa melihat breaker). */
export function hasConfiguredProvider(): boolean {
  return getProviderConfigs().some((p) => Boolean(p.apiKey));
}

export function tripBreaker(
  provider: ProviderName,
  durationMs: number = CHAT_CONFIG.circuitBreakerMs,
  now = Date.now()
) {
  openUntil.set(provider, now + durationMs);
}

/**
 * Milidetik sampai penyedia terkonfigurasi berikutnya selesai dilewati;
 * 0 bila ada yang tersedia sekarang, null bila tidak ada yang punya API key.
 */
export function msUntilNextProvider(now = Date.now()): number | null {
  const configured = getProviderConfigs().filter((p) => p.apiKey);
  if (configured.length === 0) return null;
  return Math.max(0, Math.min(...configured.map((p) => (openUntil.get(p.name) ?? 0) - now)));
}

export function recordModelCall(model: string) {
  resetUsageIfNewDay();
  dailyUsage.set(model, (dailyUsage.get(model) ?? 0) + 1);
}

export function getModelUsage(model: string): number {
  resetUsageIfNewDay();
  return dailyUsage.get(model) ?? 0;
}

/**
 * Model untuk satu putaran. Putaran pertama dan FAQ memakai model ringan;
 * setelah tool kendaraan dipanggil, memakai model rekomendasi, kecuali
 * kuotanya sudah melewati 80% batas harian.
 */
export function pickModel(
  provider: ProviderConfig,
  tier: "light" | "rec"
): string {
  if (tier === "light") return provider.lightModel;
  const limit = CHAT_CONFIG.recModelDailyLimit;
  if (
    limit > 0 &&
    getModelUsage(provider.recModel) >= limit * CHAT_CONFIG.recQuotaSwitchRatio
  ) {
    return provider.lightModel;
  }
  return provider.recModel;
}

/** Hanya untuk unit test. */
export function resetRouterState() {
  openUntil.clear();
  dailyUsage.clear();
  usageDay = "";
}
