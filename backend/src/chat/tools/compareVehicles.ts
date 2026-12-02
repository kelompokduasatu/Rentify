import { prisma } from "../../lib/prisma";
import { summarizeRatings } from "../../lib/vehicleHelpers";
import { getVehicleRatingsMap } from "../../lib/vehicleRatings";
import type { LlmToolSchema, TurnContext } from "../types";
import { wrapVehicleData } from "./cariKendaraan";
import { toChatVehicle } from "./getVehicleDetails";

export const compareVehiclesSchema: LlmToolSchema = {
  type: "function",
  function: {
    name: "compare_vehicles",
    description:
      "Bandingkan 2-3 kendaraan. Isi vehicleIds bila ID sudah diketahui, atau names (mis. [\"Avanza\", \"Innova\"]). " +
      "Bila satu nama cocok dengan lebih dari satu kendaraan, tanyakan pengguna kendaraan mana yang dimaksud.",
    parameters: {
      type: "object",
      properties: {
        vehicleIds: { type: "array", items: { type: "integer" }, minItems: 2, maxItems: 3 },
        names: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 3 },
      },
    },
  },
};

const select = {
  id: true,
  merk_model: true,
  kategori: true,
  transmisi: true,
  kapasitas: true,
  lokasi: true,
  harga_per_hari: true,
  foto_url: true,
  deskripsi: true,
  status_ketersediaan: true,
} as const;

export async function executeCompareVehicles(
  args: { vehicleIds?: unknown; names?: unknown },
  ctx: TurnContext
): Promise<Record<string, unknown>> {
  const ids = Array.isArray(args.vehicleIds)
    ? args.vehicleIds
        .map((x) => (typeof x === "string" ? Number(x) : x))
        .filter((x): x is number => typeof x === "number" && Number.isSafeInteger(x) && x > 0)
    : [];
  const names = Array.isArray(args.names)
    ? args.names.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim().slice(0, 100))
    : [];

  let vehicles: Array<{
    id: number;
    merk_model: string;
    kategori: string;
    transmisi: string;
    kapasitas: number;
    lokasi: string;
    harga_per_hari: number;
    foto_url: string;
    deskripsi: string | null;
    status_ketersediaan: string;
  }> = [];

  if (ids.length > 0) {
    if (ids.length < 2 || ids.length > 3) return { error: "Butuh 2-3 vehicleIds." };
    vehicles = await prisma.vehicle.findMany({ where: { id: { in: ids } }, select });
    const missing = ids.filter((id) => !vehicles.some((v) => v.id === id));
    if (missing.length > 0) return { error: `Kendaraan tidak ditemukan: ${missing.join(", ")}.` };
  } else if (names.length > 0) {
    if (names.length < 2 || names.length > 3) return { error: "Butuh 2-3 nama kendaraan." };
    const ambigu: Record<string, unknown> = {};
    const tidakDitemukan: string[] = [];
    for (const name of names) {
      const found = await prisma.vehicle.findMany({
        where: {
          status_ketersediaan: "AVAILABLE",
          merk_model: { contains: name, mode: "insensitive" },
        },
        select,
        take: 6,
      });
      if (found.length === 0) tidakDitemukan.push(name);
      else if (found.length > 1) {
        ambigu[name] = found.map((f) => ({ id: f.id, merk_model: f.merk_model, lokasi: f.lokasi }));
      } else vehicles.push(found[0]);
    }
    if (tidakDitemukan.length > 0 || Object.keys(ambigu).length > 0) {
      return {
        perluKlarifikasi: true,
        ...(tidakDitemukan.length > 0 ? { tidakDitemukan } : {}),
        ...(Object.keys(ambigu).length > 0 ? { kandidat: ambigu } : {}),
        catatan: "Tanyakan pengguna kendaraan mana yang dimaksud sebelum membandingkan.",
      };
    }
  } else {
    return { error: "Isi vehicleIds atau names (2-3 item)." };
  }

  const ratings = await getVehicleRatingsMap(vehicles.map((v) => v.id));
  const enriched = vehicles.map((v) => ({ ...v, ...summarizeRatings(ratings.get(v.id) ?? []) }));
  ctx.rememberVehicles(enriched.map(toChatVehicle));

  return {
    perbandingan: enriched.map((v) => ({
      id: v.id,
      merk_model: v.merk_model,
      kategori: v.kategori,
      transmisi: v.transmisi,
      kapasitas: v.kapasitas,
      lokasi: v.lokasi,
      harga_per_hari: v.harga_per_hari,
      status_ketersediaan: v.status_ketersediaan,
      averageRating: v.averageRating,
      reviewCount: v.reviewCount,
      deskripsi: wrapVehicleData(v.deskripsi),
    })),
  };
}
