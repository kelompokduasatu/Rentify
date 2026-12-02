import { prisma } from "../../lib/prisma";
import { CHAT_CONFIG } from "../config";
import { hashContent } from "./chunk";
import { embedQuery, embedTexts, isEmbeddingConfigured, toVectorLiteral } from "./embed";

/**
 * Embedding deskripsi kendaraan untuk skor semantik rekomendasi (M5).
 * Semua fungsi di sini tidak pernah melempar error ke pemanggil: kegagalan
 * berarti skor semantik tidak dipakai.
 */

interface VehicleForEmbedding {
  id: number;
  merk_model: string;
  kategori: string;
  transmisi: string;
  kapasitas: number;
  lokasi: string;
  deskripsi: string | null;
}

export function vehicleEmbeddingText(v: VehicleForEmbedding): string {
  return [
    v.merk_model,
    `${v.kategori === "MOTOR" ? "motor" : "mobil"} transmisi ${v.transmisi.toLowerCase()}`,
    `kapasitas ${v.kapasitas} orang`,
    `lokasi ${v.lokasi}`,
    v.deskripsi ?? "",
  ]
    .filter(Boolean)
    .join(". ");
}

async function upsertEmbeddings(items: { v: VehicleForEmbedding; hash: string }[]) {
  if (items.length === 0) return 0;
  const vectors = await embedTexts(items.map((i) => vehicleEmbeddingText(i.v)));
  if (!vectors) return 0;
  const model = CHAT_CONFIG.embedding.model;
  for (const [index, item] of items.entries()) {
    await prisma.$executeRaw`
      INSERT INTO vehicle_embeddings (vehicle_id, "contentHash", "embeddingModel", embedding, "updatedAt")
      VALUES (${item.v.id}, ${item.hash}, ${model}, ${toVectorLiteral(vectors[index])}::vector, NOW())
      ON CONFLICT (vehicle_id) DO UPDATE
      SET "contentHash" = EXCLUDED."contentHash",
          "embeddingModel" = EXCLUDED."embeddingModel",
          embedding = EXCLUDED.embedding,
          "updatedAt" = NOW()
    `;
  }
  return items.length;
}

/**
 * Mengisi embedding kendaraan yang belum ada atau yang isinya berubah.
 * Dipakai `npm run embed:vehicles` dan setelah POST/PATCH kendaraan.
 */
export async function refreshVehicleEmbeddings(vehicleIds?: number[]): Promise<number> {
  if (!isEmbeddingConfigured()) return 0;
  const vehicles = await prisma.vehicle.findMany({
    where: vehicleIds ? { id: { in: vehicleIds } } : {},
    select: {
      id: true,
      merk_model: true,
      kategori: true,
      transmisi: true,
      kapasitas: true,
      lokasi: true,
      deskripsi: true,
    },
  });
  if (vehicles.length === 0) return 0;

  const existing = await prisma.$queryRaw<
    { vehicle_id: number; contentHash: string; embeddingModel: string; has: boolean }[]
  >`
    SELECT vehicle_id, "contentHash", "embeddingModel", (embedding IS NOT NULL) AS has
    FROM vehicle_embeddings
    WHERE vehicle_id = ANY(${vehicles.map((v) => v.id)}::int[])
  `;
  const byId = new Map(existing.map((e) => [e.vehicle_id, e]));
  const model = CHAT_CONFIG.embedding.model;

  const stale = vehicles
    .map((v) => ({ v, hash: hashContent(vehicleEmbeddingText(v)) }))
    .filter(({ v, hash }) => {
      const e = byId.get(v.id);
      return !e || !e.has || e.contentHash !== hash || e.embeddingModel !== model;
    });

  return upsertEmbeddings(stale);
}

/** Dipanggil setelah POST/PATCH kendaraan: tanpa ditunggu, tanpa menggagalkan. */
export function refreshVehicleEmbeddingInBackground(vehicleId: number) {
  if (!isEmbeddingConfigured()) return;
  refreshVehicleEmbeddings([vehicleId]).catch(() => {
    console.warn(`[chat] Embedding kendaraan ${vehicleId} gagal dibuat; skor semantik dilewati.`);
  });
}

/**
 * Skor semantik [0, 1] per kandidat: cosine antara embedding `kebutuhan` dan
 * embedding kendaraan, dinormalisasi min-max antarkandidat. Kandidat tanpa
 * embedding mendapat rata-rata kandidat lain. `undefined` bila tidak tersedia.
 */
export async function semanticScores(
  kebutuhan: string,
  vehicleIds: number[]
): Promise<Map<number, number> | undefined> {
  if (vehicleIds.length === 0 || !isEmbeddingConfigured()) return undefined;
  try {
    const query = await embedQuery(kebutuhan);
    if (!query) return undefined;
    const rows = await prisma.$queryRaw<{ vehicle_id: number; sim: number }[]>`
      SELECT vehicle_id, (1 - (embedding <=> ${toVectorLiteral(query)}::vector))::float8 AS sim
      FROM vehicle_embeddings
      WHERE embedding IS NOT NULL AND vehicle_id = ANY(${vehicleIds}::int[])
    `;
    if (rows.length === 0) return undefined;
    return normalizeSemantic(rows, vehicleIds);
  } catch {
    return undefined;
  }
}

/** Fungsi murni: min-max sim antarkandidat; kandidat tanpa data = rata-rata. */
export function normalizeSemantic(
  rows: { vehicle_id: number; sim: number }[],
  vehicleIds: number[]
): Map<number, number> {
  const sims = rows.map((r) => r.sim);
  const min = Math.min(...sims);
  const max = Math.max(...sims);
  const scaled = new Map(
    rows.map((r) => [r.vehicle_id, max === min ? 1 : (r.sim - min) / (max - min)])
  );
  const mean = [...scaled.values()].reduce((a, b) => a + b, 0) / scaled.size;
  const out = new Map<number, number>();
  for (const id of vehicleIds) out.set(id, scaled.get(id) ?? mean);
  return out;
}
