import { CHAT_CONFIG, type ProviderConfig } from "./config";
import { buildSystemPrompt } from "./prompt";
import { chatCompletion, LlmError, type LlmCallResult } from "./providers/llmClient";
import {
  getAvailableProviders,
  msUntilNextProvider,
  pickModel,
  recordModelCall,
  tripBreaker,
} from "./providers/router";
import { executeTool, isVehicleTool, TOOL_SCHEMAS } from "./tools";
import { TurnContext, type LlmMessage, type VehicleCard } from "./types";
import {
  extractRupiahAmounts,
  findUnsupportedAmounts,
  looksDegenerate,
  stripUnsupportedAmounts,
  toPlainText,
} from "./validator";

export interface TurnInput {
  /** Pesan pengguna yang sudah dimasking. */
  message: string;
  /** Riwayat USER/ASSISTANT sebelum pesan ini, urut kronologis. */
  history: { role: "user" | "assistant"; content: string }[];
  now?: Date;
  signal?: AbortSignal;
}

export interface TurnResult {
  text: string;
  cards: VehicleCard[];
  provider: string;
  model: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  toolRounds: number;
  context: TurnContext;
  /** Jawaban direvisi karena memuat nominal Rupiah yang tidak ada di data tool. */
  revised: boolean;
}

export class OrchestratorError extends Error {
  constructor(
    readonly code: "LLM_UNAVAILABLE",
    message: string
  ) {
    super(message);
    this.name = "OrchestratorError";
  }
}

const FALLBACK_WITH_CARDS =
  "Ini pilihan yang paling cocok menurut data Rentify. Detail lengkap ada di kartu kendaraan.";
const FALLBACK_EMPTY =
  "Maaf, saya belum bisa menjawab itu. Coba tanyakan dengan kalimat lain, atau cari langsung di katalog.";

async function runWithProvider(
  provider: ProviderConfig,
  input: TurnInput
): Promise<TurnResult> {
  const now = input.now ?? new Date();
  const budget = provider.degraded ? CHAT_CONFIG.degraded : CHAT_CONFIG.normal;
  const ctx = new TurnContext({ now, ragTopK: budget.ragTopK });

  // Nominal yang disebut pengguna sendiri (mis. budget) boleh diulang.
  for (const n of extractRupiahAmounts(input.message)) ctx.allowedAmounts.add(n);

  const messages: LlmMessage[] = [
    { role: "system", content: buildSystemPrompt(now) },
    ...input.history.slice(-budget.historyMessages),
    { role: "user", content: input.message },
  ];

  let tier: "light" | "rec" = "light";
  let rounds = 0;
  let lastText = "";
  let tokensIn = 0;
  let tokensOut = 0;
  let model = provider.lightModel;
  const started = Date.now();

  for (;;) {
    const toolsAllowed = rounds < budget.maxToolRounds;
    model = pickModel(provider, tier);
    recordModelCall(model);

    const result: LlmCallResult = await chatCompletion({
      provider,
      model,
      messages,
      tools: TOOL_SCHEMAS,
      // Setelah batas putaran, LLM dipanggil sekali lagi tanpa boleh memakai tool.
      toolChoice: toolsAllowed ? "auto" : "none",
      signal: input.signal,
    });
    tokensIn += result.tokensIn;
    tokensOut += result.tokensOut;

    const calls = result.message.tool_calls ?? [];
    if (result.message.content?.trim()) lastText = result.message.content.trim();

    if (calls.length === 0 || !toolsAllowed) break;

    messages.push(result.message);
    for (const call of calls) {
      const output = await executeTool(call.function.name, call.function.arguments, ctx);
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(output),
      });
      if (isVehicleTool(call.function.name)) tier = "rec";
    }
    rounds++;
  }

  let text = toPlainText(lastText);
  if (!text || looksDegenerate(text)) {
    if (text) console.warn("[chat] Jawaban LLM rusak, diganti teks cadangan.");
    text = ctx.cards.length > 0 ? FALLBACK_WITH_CARDS : FALLBACK_EMPTY;
  }

  // Validator keluaran: nominal Rupiah harus berasal dari data tool giliran ini.
  for (const card of ctx.cards) ctx.allowedAmounts.add(card.harga_per_hari);
  const unsupported = findUnsupportedAmounts(text, ctx.allowedAmounts);
  let revised = false;
  if (unsupported.length > 0) {
    console.warn("[chat] Jawaban memuat nominal di luar data tool, direvisi:", unsupported);
    text = stripUnsupportedAmounts(text, ctx.allowedAmounts);
    revised = true;
  }

  return {
    text,
    cards: ctx.cards,
    provider: provider.name,
    model,
    latencyMs: Date.now() - started,
    tokensIn,
    tokensOut,
    toolRounds: rounds,
    context: ctx,
    revised,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new Error("aborted"));
      },
      { once: true }
    );
  });
}

/**
 * Menjalankan satu giliran. Bila penyedia gagal, giliran diulang dari awal ke
 * penyedia berikutnya (anggaran token lebih ketat untuk penyedia cadangan).
 * Penyedia yang gagal dilewati sementara: selama retry-after untuk 429/503,
 * 30 detik untuk timeout/5xx lain, 60 detik untuk key ditolak. Bila semua
 * penyedia sedang dilewati, tunggu yang paling cepat pulih (maks 20 detik)
 * alih-alih langsung gagal.
 */
export async function runTurn(input: TurnInput): Promise<TurnResult> {
  const deadline = Date.now() + CHAT_CONFIG.maxWaitForProviderMs;
  const maxAttempts = 5;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const provider = getAvailableProviders()[0];
    if (!provider) {
      const wait = msUntilNextProvider();
      if (wait === null || Date.now() + wait > deadline) break;
      await sleep(wait + 50, input.signal);
      continue;
    }

    try {
      return await runWithProvider(provider, input);
    } catch (error) {
      if (input.signal?.aborted) throw error;
      if (error instanceof LlmError) {
        console.warn(`[chat] ${error.message} Mencoba penyedia berikutnya.`);
        tripBreaker(provider.name, error.breakerMs);
        continue;
      }
      throw error;
    }
  }

  throw new OrchestratorError("LLM_UNAVAILABLE", "Semua penyedia LLM gagal.");
}
