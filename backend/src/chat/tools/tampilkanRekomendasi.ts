import { CHAT_CONFIG } from "../config";
import type { LlmToolSchema, TurnContext, VehicleCard } from "../types";

export const tampilkanRekomendasiSchema: LlmToolSchema = {
  type: "function",
  function: {
    name: "tampilkan_rekomendasi",
    description:
      "Tampilkan 1-3 kartu kendaraan ke pengguna. Satu-satunya cara menampilkan kartu. " +
      "vehicleId harus berasal dari hasil cari_kendaraan, get_vehicle_details, atau compare_vehicles di giliran ini.",
    parameters: {
      type: "object",
      properties: {
        rekomendasi: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              vehicleId: { type: "integer" },
              alasan: {
                type: "string",
                description: "Alasan singkat (maks 120 karakter) mengapa cocok untuk pengguna.",
              },
            },
            required: ["vehicleId", "alasan"],
          },
        },
      },
      required: ["rekomendasi"],
    },
  },
};

export interface RecommendationItem {
  vehicleId: number;
  alasan: string;
}

/**
 * Penyaring rekomendasi (fungsi murni): membuang ID di luar hasil tool
 * giliran ini, menghapus duplikat, memotong alasan, dan membatasi 3 item.
 */
export function filterRecommendations(
  raw: unknown,
  allowedIds: ReadonlySet<number>
): { accepted: RecommendationItem[]; rejected: unknown[] } {
  const { maxCards, alasanMaxLength } = CHAT_CONFIG.recommendation;
  const accepted: RecommendationItem[] = [];
  const rejected: unknown[] = [];
  const seen = new Set<number>();
  const list = Array.isArray(raw) ? raw : [];

  for (const item of list) {
    const obj = (item ?? {}) as { vehicleId?: unknown; alasan?: unknown };
    const id =
      typeof obj.vehicleId === "number"
        ? obj.vehicleId
        : typeof obj.vehicleId === "string" && /^\d+$/.test(obj.vehicleId.trim())
          ? Number(obj.vehicleId.trim())
          : NaN;

    if (!Number.isSafeInteger(id) || !allowedIds.has(id) || seen.has(id)) {
      rejected.push(obj.vehicleId ?? item);
      continue;
    }
    if (accepted.length >= maxCards) {
      rejected.push(id);
      continue;
    }

    seen.add(id);
    const alasanRaw = typeof obj.alasan === "string" ? obj.alasan.replace(/\s+/g, " ").trim() : "";
    const alasan =
      alasanRaw.length > alasanMaxLength
        ? `${alasanRaw.slice(0, alasanMaxLength - 1)}…`
        : alasanRaw;
    accepted.push({ vehicleId: id, alasan });
  }

  return { accepted, rejected };
}

/**
 * Eksekusi `tampilkan_rekomendasi`. Kartu dibangun dari data hasil tool
 * (harga, foto, rating, lokasi); LLM hanya menyumbang `alasan`.
 */
export function executeTampilkanRekomendasi(
  args: { rekomendasi?: unknown },
  ctx: TurnContext
): Record<string, unknown> {
  const allowed = new Set(ctx.vehicles.keys());
  const { accepted, rejected } = filterRecommendations(args.rekomendasi, allowed);

  if (rejected.length > 0) {
    console.warn("[chat] tampilkan_rekomendasi menolak ID di luar hasil tool:", rejected);
    for (const r of rejected) {
      if (typeof r === "number") ctx.rejectedCardIds.push(r);
    }
  }

  const cards: VehicleCard[] = accepted.map(({ vehicleId, alasan }) => {
    const v = ctx.vehicles.get(vehicleId)!;
    return { ...v, alasan, url: `/vehicles/${v.id}` };
  });

  // Panggilan berikutnya pada giliran yang sama menggantikan kartu sebelumnya.
  if (cards.length > 0) ctx.cards = cards;

  return {
    ditampilkan: cards.map((c) => ({ id: c.id, merk_model: c.merk_model })),
    ditolak: rejected,
    ...(cards.length === 0
      ? { catatan: "Tidak ada kartu yang ditampilkan. Pakai ID dari hasil cari_kendaraan di giliran ini." }
      : {}),
  };
}
