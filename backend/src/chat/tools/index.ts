import type { LlmToolSchema, TurnContext } from "../types";
import { cariKendaraanSchema, executeCariKendaraan } from "./cariKendaraan";
import { compareVehiclesSchema, executeCompareVehicles } from "./compareVehicles";
import { executeGetVehicleDetails, getVehicleDetailsSchema } from "./getVehicleDetails";
import { executeSearchKnowledge, searchKnowledgeSchema } from "./searchKnowledge";
import {
  executeTampilkanRekomendasi,
  tampilkanRekomendasiSchema,
} from "./tampilkanRekomendasi";

/**
 * Registri tool chatbot. Semuanya hanya membaca data dan dieksekusi di
 * server; LLM hanya meminta. `handoff_to_human` menyusul setelah halaman
 * bantuan tersedia (docs/chatbot/fitur/11-handsoff.md).
 */
type Executor = (args: Record<string, unknown>, ctx: TurnContext) => Promise<unknown> | unknown;

const TOOLS: Record<string, { schema: LlmToolSchema; execute: Executor; vehicleTool: boolean }> = {
  search_knowledge: { schema: searchKnowledgeSchema, execute: executeSearchKnowledge, vehicleTool: false },
  cari_kendaraan: { schema: cariKendaraanSchema, execute: executeCariKendaraan, vehicleTool: true },
  tampilkan_rekomendasi: {
    schema: tampilkanRekomendasiSchema,
    execute: executeTampilkanRekomendasi,
    vehicleTool: false,
  },
  get_vehicle_details: { schema: getVehicleDetailsSchema, execute: executeGetVehicleDetails, vehicleTool: true },
  compare_vehicles: { schema: compareVehiclesSchema, execute: executeCompareVehicles, vehicleTool: true },
};

export const TOOL_SCHEMAS: LlmToolSchema[] = Object.values(TOOLS).map((t) => t.schema);

export function isVehicleTool(name: string): boolean {
  return TOOLS[name]?.vehicleTool ?? false;
}

/** Menjalankan satu tool. Error tidak dilempar, tapi dikembalikan ke LLM. */
export async function executeTool(
  name: string,
  rawArguments: string,
  ctx: TurnContext
): Promise<unknown> {
  const tool = TOOLS[name];
  if (!tool) return { error: `Tool ${name} tidak dikenal.` };

  let args: Record<string, unknown>;
  try {
    const parsed = rawArguments && rawArguments.trim() ? JSON.parse(rawArguments) : {};
    args = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return { error: "Argumen tool bukan JSON yang valid." };
  }

  try {
    const result = await tool.execute(args, ctx);
    ctx.toolLog.push({ name, args, result });
    if (tool.vehicleTool) ctx.usedVehicleTool = true;
    return result;
  } catch (error) {
    console.error(`[chat] Tool ${name} gagal:`, error);
    const result = { error: "Terjadi kesalahan saat menjalankan tool. Coba lagi atau jelaskan ke pengguna." };
    ctx.toolLog.push({ name, args, result });
    return result;
  }
}
