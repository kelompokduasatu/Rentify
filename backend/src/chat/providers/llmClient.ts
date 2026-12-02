import { CHAT_CONFIG, type ProviderConfig } from "../config";
import type {
  LlmMessage,
  LlmToolCall,
  LlmToolSchema,
} from "../types";

export interface LlmCallResult {
  provider: ProviderConfig["name"];
  model: string;
  /** Pesan asisten yang sudah dibersihkan, siap dikirim balik ke LLM. */
  message: Extract<LlmMessage, { role: "assistant" }>;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
}

/**
 * Error panggilan LLM. `retryable` berarti giliran boleh diulang ke penyedia
 * berikutnya; `tripsBreaker` berarti penyedia ini dilewati sementara.
 */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly provider: string,
    readonly status: number | null,
    readonly tripsBreaker: boolean
  ) {
    super(message);
    this.name = "LlmError";
  }
}

interface RawChoiceMessage {
  content?: string | null;
  tool_calls?: Array<{
    id?: string;
    type?: string;
    function?: { name?: string; arguments?: string };
    extra_content?: unknown;
  }>;
  extra_content?: unknown;
}

/**
 * Hanya field yang dibutuhkan yang dikirim balik. Field lain (mis. `reasoning`
 * dari Groq) dibuang, sedangkan `extra_content` (thought signature Gemini 3)
 * dipertahankan karena wajib ada pada putaran berikutnya.
 */
export function sanitizeAssistantMessage(
  raw: RawChoiceMessage
): Extract<LlmMessage, { role: "assistant" }> {
  const toolCalls: LlmToolCall[] = [];
  for (const [index, tc] of (raw.tool_calls ?? []).entries()) {
    if (!tc?.function?.name) continue;
    toolCalls.push({
      id: tc.id && tc.id.length > 0 ? tc.id : `call_${index}`,
      type: "function",
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments ?? "{}",
      },
      ...(tc.extra_content !== undefined ? { extra_content: tc.extra_content } : {}),
    });
  }

  return {
    role: "assistant",
    content: typeof raw.content === "string" ? raw.content : null,
    ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
    ...(raw.extra_content !== undefined ? { extra_content: raw.extra_content } : {}),
  };
}

/**
 * Memanggil `<baseURL>/chat/completions` dengan format OpenAI memakai `fetch`
 * bawaan Node. Tidak ada dependency SDK.
 */
export async function chatCompletion(params: {
  provider: ProviderConfig;
  model: string;
  messages: LlmMessage[];
  tools?: LlmToolSchema[];
  toolChoice?: "auto" | "none";
  signal?: AbortSignal;
}): Promise<LlmCallResult> {
  const { provider, model, messages, tools, toolChoice, signal } = params;
  if (!provider.apiKey) {
    throw new LlmError(`API key ${provider.name} belum diisi.`, provider.name, null, true);
  }

  const timeout = AbortSignal.timeout(CHAT_CONFIG.llmTimeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const started = Date.now();

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: CHAT_CONFIG.temperature,
    max_tokens: CHAT_CONFIG.maxCompletionTokens,
  };
  if (CHAT_CONFIG.reasoningEffort && provider.name !== "openrouter") {
    body.reasoning_effort = CHAT_CONFIG.reasoningEffort;
  }
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = toolChoice ?? "auto";
  }

  let response: Response;
  try {
    response = await fetch(new URL("chat/completions", provider.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: combined,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    const isTimeout = timeout.aborted;
    throw new LlmError(
      isTimeout
        ? `${provider.name} tidak menjawab dalam ${CHAT_CONFIG.llmTimeoutMs / 1000} detik.`
        : `${provider.name} tidak dapat dihubungi.`,
      provider.name,
      null,
      true
    );
  }

  if (!response.ok) {
    // Isi error tidak ditulis ke log: bisa memuat potongan prompt.
    await response.body?.cancel().catch(() => undefined);
    const status = response.status;
    const trips = status === 429 || status >= 500 || status === 401 || status === 403;
    throw new LlmError(
      `${provider.name} membalas HTTP ${status}.`,
      provider.name,
      status,
      trips
    );
  }

  let data: {
    choices?: Array<{ message?: RawChoiceMessage }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  try {
    data = await response.json();
  } catch {
    throw new LlmError(`${provider.name} membalas JSON tidak valid.`, provider.name, response.status, true);
  }

  const rawMessage = data.choices?.[0]?.message;
  if (!rawMessage) {
    throw new LlmError(`${provider.name} membalas tanpa pilihan jawaban.`, provider.name, response.status, true);
  }

  return {
    provider: provider.name,
    model,
    message: sanitizeAssistantMessage(rawMessage),
    latencyMs: Date.now() - started,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
  };
}
