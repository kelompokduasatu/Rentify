import { getVehicleDetail } from "../../lib/vehicleDetail";
import type { ChatVehicle, LlmToolSchema, TurnContext } from "../types";
import { wrapVehicleData } from "./cariKendaraan";

export const getVehicleDetailsSchema: LlmToolSchema = {
  type: "function",
  function: {
    name: "get_vehicle_details",
    description:
      "Detail satu kendaraan: spesifikasi, harga, rating, ulasan terbaru, dan tanggal yang sudah terpakai.",
    parameters: {
      type: "object",
      properties: {
        vehicleId: { type: "integer", description: "ID kendaraan dari hasil tool sebelumnya." },
      },
      required: ["vehicleId"],
    },
  },
};

function parseId(raw: unknown): number | null {
  const n = typeof raw === "string" && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : raw;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : null;
}

export function toChatVehicle(v: {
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
}): ChatVehicle {
  return {
    id: v.id,
    merk_model: v.merk_model,
    kategori: v.kategori,
    transmisi: v.transmisi,
    kapasitas: v.kapasitas,
    lokasi: v.lokasi,
    harga_per_hari: v.harga_per_hari,
    foto_url: v.foto_url,
    averageRating: v.averageRating,
    reviewCount: v.reviewCount,
  };
}

/** Memakai ulang logika `GET /api/vehicles/:id`, tanpa data pribadi Host. */
export async function executeGetVehicleDetails(
  args: { vehicleId?: unknown },
  ctx: TurnContext
): Promise<Record<string, unknown>> {
  const id = parseId(args.vehicleId);
  if (id === null) return { error: "vehicleId harus bilangan bulat positif." };

  const detail = await getVehicleDetail(id);
  if (!detail) return { error: `Kendaraan dengan ID ${id} tidak ditemukan.` };

  const vehicle = toChatVehicle(detail);
  ctx.rememberVehicles([vehicle]);

  return {
    id: detail.id,
    merk_model: detail.merk_model,
    kategori: detail.kategori,
    transmisi: detail.transmisi,
    kapasitas: detail.kapasitas,
    lokasi: detail.lokasi,
    harga_per_hari: detail.harga_per_hari,
    status_ketersediaan: detail.status_ketersediaan,
    averageRating: detail.averageRating,
    reviewCount: detail.reviewCount,
    deskripsi: wrapVehicleData(detail.deskripsi),
    hostTerverifikasi: detail.host.verificationStatus === "VERIFIED",
    ulasanTerbaru: detail.reviews.slice(0, 3).map((r) => ({
      rating: r.rating,
      testimoni: wrapVehicleData(r.testimoni),
    })),
    tanggalTerpakai: detail.bookedDates.map((b) => ({
      mulai: b.tanggal_mulai,
      selesai: b.tanggal_selesai,
    })),
  };
}
