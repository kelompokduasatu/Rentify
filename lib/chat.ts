import { BACKEND_URL } from "./session";

/** Satu kartu kendaraan dari event `cards`. Datanya dari database, bukan dari LLM. */
export interface ChatVehicleCard {
  id: number;
  merk_model: string;
  kategori: string;
  transmisi: string;
  kapasitas: number;
  lokasi: string;
  harga_per_hari: number;
  foto_url: string;
  averageRating: number | null;
  reviewCount: number;
  alasan: string;
  url: string;
}

export type ChatStreamEvent =
  | { type: "meta"; sessionId: string; messageId: string }
  | { type: "cards"; vehicles: ChatVehicleCard[] }
  | { type: "token"; text: string }
  | { type: "revise"; text: string }
  | { type: "done"; provider: string; model: string; latencyMs: number }
  | { type: "error"; code: string; message: string };

export interface ChatTranscriptMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  cards: ChatVehicleCard[];
  feedback: -1 | 1 | null;
}

/** Error sebelum stream dimulai (status HTTP 400, 403, 404, 429, 503). */
export class ChatRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
    this.name = "ChatRequestError";
  }
}

async function readError(response: Response, fallback: string): Promise<ChatRequestError> {
  try {
    const data: { message?: string; code?: string } = await response.json();
    return new ChatRequestError(data.message || fallback, response.status, data.code);
  } catch {
    return new ChatRequestError(fallback, response.status);
  }
}

function parseBlock(block: string): ChatStreamEvent | null {
  let event = "";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith(":")) continue; // komentar / heartbeat
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!event || data.length === 0) return null;
  try {
    return { type: event, ...JSON.parse(data.join("\n")) } as ChatStreamEvent;
  } catch {
    return null;
  }
}

/**
 * Mengirim pesan ke `POST /api/chat` dan membaca balasan SSE dengan `fetch` +
 * `ReadableStream` (EventSource bawaan browser hanya mendukung GET).
 * Urutan event: meta, cards (bila ada), token*, lalu done atau error.
 */
export async function streamChat(params: {
  message: string;
  sessionId?: string | null;
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
}): Promise<void> {
  const response = await fetch(`${BACKEND_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    credentials: "include",
    cache: "no-store",
    signal: params.signal,
    body: JSON.stringify({
      message: params.message,
      ...(params.sessionId ? { sessionId: params.sessionId } : {}),
    }),
  });

  if (!response.ok) {
    throw await readError(response, "Asisten sedang sibuk. Coba lagi sebentar.");
  }
  if (!response.body) {
    throw new ChatRequestError("Balasan asisten kosong.", response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    buffer = buffer.replace(/\r\n/g, "\n");

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const event = parseBlock(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      if (event) params.onEvent(event);
      boundary = buffer.indexOf("\n\n");
    }

    if (done) {
      const tail = parseBlock(buffer);
      if (tail) params.onEvent(tail);
      return;
    }
  }
}

/** Memuat ulang riwayat sesi (hanya untuk pemilik sesi). */
export async function loadChatSession(sessionId: string): Promise<ChatTranscriptMessage[]> {
  const response = await fetch(`${BACKEND_URL}/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw await readError(response, "Riwayat percakapan tidak dapat dimuat.");
  const data: { messages?: ChatTranscriptMessage[] } = await response.json();
  return data.messages ?? [];
}

/** Suka (1) atau tidak suka (-1) untuk satu jawaban; feedback kedua menimpa yang pertama. */
export async function sendFeedback(messageId: string, rating: -1 | 1, comment?: string): Promise<void> {
  const response = await fetch(`${BACKEND_URL}/api/chat/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ messageId, rating, ...(comment ? { comment } : {}) }),
  });
  if (!response.ok) throw await readError(response, "Feedback gagal dikirim.");
}
