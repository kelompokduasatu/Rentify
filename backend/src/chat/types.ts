/** Tipe bersama chatbot: pesan format OpenAI, kartu kendaraan, konteks giliran. */

export interface LlmToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  /** Gemini 3 mengembalikan thought signature di sini; wajib dikirim balik. */
  extra_content?: unknown;
}

export type LlmMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: LlmToolCall[];
      extra_content?: unknown;
    }
  | { role: "tool"; tool_call_id: string; content: string };

export interface LlmToolSchema {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

/** Data kendaraan ringkas hasil tool, sumber satu-satunya untuk kartu. */
export interface ChatVehicle {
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
}

export interface VehicleCard extends ChatVehicle {
  alasan: string;
  url: string;
}

export interface ToolLogEntry {
  name: string;
  args: unknown;
  result: unknown;
}

/**
 * Status satu giliran: ID kendaraan yang boleh tampil sebagai kartu,
 * angka Rupiah yang sah, dan kartu yang sudah dipilih.
 */
export class TurnContext {
  /** Kendaraan yang dikembalikan tool kendaraan pada giliran ini. */
  readonly vehicles = new Map<number, ChatVehicle>();
  /** Angka Rupiah yang sah disebut di jawaban (harga, total, budget). */
  readonly allowedAmounts = new Set<number>();
  readonly toolLog: ToolLogEntry[] = [];
  cards: VehicleCard[] = [];
  usedVehicleTool = false;
  usedKnowledgeTool = false;
  rejectedCardIds: number[] = [];

  constructor(
    readonly options: {
      now: Date;
      ragTopK: number;
    }
  ) {}

  rememberVehicles(list: ChatVehicle[]) {
    for (const v of list) {
      this.vehicles.set(v.id, v);
      this.allowedAmounts.add(v.harga_per_hari);
    }
  }
}
