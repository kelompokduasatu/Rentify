/**
 * Konfigurasi chatbot asisten sewa: ID model, batas token dan putaran,
 * batas laju, dan bobot skor rekomendasi. Lihat docs/chatbot/design-chatbot.md.
 */

function envString(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : fallback;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export type ProviderName = "gemini" | "groq" | "openrouter";

export interface ProviderConfig {
  name: ProviderName;
  baseUrl: string;
  apiKey: string | undefined;
  /** Model untuk putaran ringan (sapaan, FAQ, putaran pertama). */
  lightModel: string;
  /** Model untuk memilih dan menjelaskan rekomendasi kendaraan. */
  recModel: string;
  /** Penyedia cadangan memakai anggaran token yang lebih ketat (Groq 8K TPM). */
  degraded: boolean;
  /** Timeout satu panggilan. Gemini tier gratis teramati 12–14 detik per putaran. */
  timeoutMs: number;
}

// Base URL ditulis sebagai konstanta. Override lewat env (GEMINI_BASE_URL,
// GROQ_BASE_URL, OPENROUTER_BASE_URL) hanya untuk pengujian lokal dengan
// server tiruan berformat OpenAI.
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const GROQ_BASE_URL = "https://api.groq.com/openai/v1/";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/";

/**
 * Urutan penyedia dari LLM_PROVIDER_ORDER, mis. "groq,gemini". Nama yang
 * tidak dikenal diabaikan; penyedia yang tidak disebut ditaruh di belakang
 * dengan urutan bawaan. Fungsi murni supaya bisa diuji.
 */
export function orderProviders<T extends { name: ProviderName }>(
  providers: T[],
  order: string | undefined
): T[] {
  const wanted = (order ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const rank = (name: ProviderName) => {
    const i = wanted.indexOf(name);
    return i === -1 ? wanted.length : i;
  };
  return providers
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p.name) - rank(b.p.name) || a.i - b.i)
    .map(({ p }) => p);
}

/** Daftar penyedia sesuai urutan fallback: bawaan Gemini, Groq, OpenRouter. */
export function getProviderConfigs(): ProviderConfig[] {
  return orderProviders(buildProviderConfigs(), process.env.LLM_PROVIDER_ORDER);
}

function buildProviderConfigs(): ProviderConfig[] {
  // 3 Des 2026: hanya gemini-3.5-flash-lite yang stabil (3/3 lolos, ±1-2 detik);
  // gemini-3.1-flash-lite, 3.5/3.6/3.7/3.8-flash dan flash-latest membalas 503.
  const light = envString("LLM_MODEL_LIGHT", "gemini-3.5-flash-lite");
  const rec = envString("LLM_MODEL_REC", "gemini-3.5-flash-lite");
  const groq = envString("LLM_MODEL_GROQ", "openai/gpt-oss-120b");
  const openrouter = process.env.LLM_MODEL_OPENROUTER?.trim() ?? "";

  const providers: ProviderConfig[] = [
    {
      name: "gemini",
      baseUrl: envString("GEMINI_BASE_URL", GEMINI_BASE_URL),
      apiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
      lightModel: light,
      recModel: rec,
      degraded: false,
      timeoutMs: envInt("LLM_TIMEOUT_GEMINI_MS", 30_000),
    },
    {
      name: "groq",
      baseUrl: envString("GROQ_BASE_URL", GROQ_BASE_URL),
      apiKey: process.env.GROQ_API_KEY?.trim() || undefined,
      lightModel: groq,
      recModel: groq,
      degraded: true,
      timeoutMs: envInt("LLM_TIMEOUT_GROQ_MS", 15_000),
    },
  ];

  if (openrouter) {
    providers.push({
      name: "openrouter",
      baseUrl: envString("OPENROUTER_BASE_URL", OPENROUTER_BASE_URL),
      apiKey: process.env.OPENROUTER_API_KEY?.trim() || undefined,
      lightModel: openrouter,
      recModel: openrouter,
      degraded: true,
      timeoutMs: 15_000,
    });
  }

  return providers;
}

export const CHAT_CONFIG = {
  /** Key ditolak atau error permanen: penyedia dilewati selama ini. */
  circuitBreakerMs: 60_000,
  /** Timeout, putus koneksi, 500/502/504: biasanya pulih dalam setengah menit. */
  transientBreakerMs: 30_000,
  /** 429 dan 503 (kelebihan beban): dilewati sesuai retry-after, dibatasi rentang ini. */
  rateLimitBreakerMinMs: 2_000,
  rateLimitBreakerDefaultMs: 10_000,
  /**
   * Bila semua penyedia sedang dilewati, tunggu yang paling cepat pulih maks
   * selama ini. Groq gratis (8K token/menit) butuh ±15-20 detik untuk pulih.
   */
  maxWaitForProviderMs: 20_000,
  /** Bila pemakaian model rekomendasi melewati rasio ini, pakai model ringan. */
  recQuotaSwitchRatio: 0.8,
  /** Batas harian model rekomendasi di AI Studio; 0 = tidak dipantau. */
  get recModelDailyLimit() {
    return envInt("LLM_REC_DAILY_LIMIT", 0);
  },
  /** Batas global pesan chatbot per hari (seluruh pengguna). */
  get dailyMessageLimit() {
    return envInt("CHAT_DAILY_LIMIT", 1500);
  },

  /** 0 = paling konsisten mengikuti aturan prompt (uji demo 3 Des 2026). */
  get temperature() {
    const raw = Number(process.env.LLM_TEMPERATURE);
    return Number.isFinite(raw) && raw >= 0 && raw <= 2 && process.env.LLM_TEMPERATURE?.trim() ? raw : 0;
  },
  // Model Gemini 3 dan gpt-oss menghitung token "berpikir" ke batas ini, jadi
  // dibuat longgar supaya jawaban tidak terpotong kosong. Panjang jawaban
  // dijaga lewat system prompt.
  maxCompletionTokens: 4096,
  /** Opsional: "low" | "medium" | "high"; kosong = tidak dikirim (default penyedia). */
  get reasoningEffort() {
    return process.env.LLM_REASONING_EFFORT?.trim() || undefined;
  },

  /** Anggaran normal (Gemini). */
  normal: { historyMessages: 6, ragTopK: 4, maxToolRounds: 3 },
  /** Anggaran ketat saat jatuh ke Groq atau OpenRouter (±6.000 token/giliran). */
  degraded: { historyMessages: 3, ragTopK: 2, maxToolRounds: 2 },

  message: { minLength: 1, maxLength: 1000 },
  feedbackCommentMax: 500,

  rateLimit: {
    userPerMinute: 5,
    userPerHour: 20,
    anonPerHourPerIp: 10,
  },

  recommendation: {
    candidateLimit: 20,
    resultLimit: 5,
    maxCards: 3,
    alasanMaxLength: 120,
    deskripsiMaxLength: 200,
    budgetTolerance: 0.1,
    /** Bobot awal skor; semantik dibagi rata bila tidak tersedia. */
    weights: { semantic: 0.4, price: 0.3, rating: 0.3 },
    /** Kekuatan prior rata-rata Bayes (jumlah ulasan semu). */
    bayesPriorCount: 3,
    /** Prior bila platform belum punya ulasan sama sekali. */
    defaultGlobalRating: 4,
  },

  rag: {
    candidatesPerMethod: 10,
    rrfK: 60,
    /** Ambang awal cosine; ditetapkan ulang dari golden set (fitur 10). */
    get minCosine() {
      const raw = Number(process.env.RAG_MIN_COSINE);
      return Number.isFinite(raw) && raw > 0 ? raw : 0.55;
    },
    chunkMinTokens: 300,
    chunkMaxTokens: 500,
    chunkOverlapTokens: 50,
  },

  embedding: {
    get model() {
      return envString("EMBEDDING_MODEL", "gemini-embedding-2");
    },
    dimensions: 768,
    timeoutMs: 10_000,
  },

  faqCache: {
    ttlMs: 24 * 60 * 60 * 1000,
    maxEntries: 200,
  },

  anonCookieName: "rentify_chat",
  anonCookieMaxAgeMs: 30 * 24 * 60 * 60 * 1000,
} as const;

/**
 * Alias wilayah DIY: "Jogja" dkk. dicari sebagai lokasi yang mengandung salah
 * satu kabupaten/kota di DIY.
 */
export const DIY_ALIASES = [
  "yogyakarta",
  "jogja",
  "jogjakarta",
  "yogya",
  "jogya",
  "yogyakarta raya",
  "diy",
  "daerah istimewa yogyakarta",
  "di yogyakarta",
];

export const DIY_REGIONS = [
  "Yogyakarta",
  "Sleman",
  "Bantul",
  "Kulon Progo",
  "Kulonprogo",
  "Gunungkidul",
  "Gunung Kidul",
];
