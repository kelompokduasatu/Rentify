import type { Prisma } from "@prisma/client";
import {
  BOOKING_CONFLICT_STATUSES,
  MAX_RENTAL_DAYS,
  calculateRentalDurationDays,
  parseDateOnlyUtc,
} from "../../lib/bookingHelpers";
import { prisma } from "../../lib/prisma";
import {
  buildVehicleWhereClause,
  parseVehicleListQuery,
} from "../../lib/vehicleQuery";
import { summarizeRatings } from "../../lib/vehicleHelpers";
import {
  getGlobalGuestAverageRating,
  getVehicleRatingsMap,
} from "../../lib/vehicleRatings";
import { CHAT_CONFIG, DIY_ALIASES, DIY_REGIONS } from "../config";
import { semanticScores } from "../rag/vehicleEmbeddings";
import type { ChatVehicle, LlmToolSchema, TurnContext } from "../types";

export const cariKendaraanSchema: LlmToolSchema = {
  type: "function",
  function: {
    name: "cari_kendaraan",
    description:
      "Cari dan beri peringkat kendaraan Rentify yang tersedia. Semua argumen opsional. " +
      "Isi tanggal_mulai dan tanggal_selesai bila pengguna menyebut tanggal sewa, supaya " +
      "kendaraan yang sudah dipesan pada tanggal itu tidak ikut.",
    parameters: {
      type: "object",
      properties: {
        city: { type: "string", description: "Kota/lokasi, mis. \"Yogyakarta\" atau \"Jogja\"." },
        kategori: { type: "string", enum: ["MOBIL", "MOTOR"] },
        transmisi: { type: "string", enum: ["AUTOMATIC", "MANUAL"] },
        maxPrice: { type: "integer", description: "Budget maksimal, Rupiah per hari." },
        minCapacity: { type: "integer", description: "Jumlah penumpang minimal." },
        search: { type: "string", description: "Kata kunci merk/model, mis. \"Avanza\"." },
        kebutuhan: {
          type: "string",
          description: "Kebutuhan pengguna dalam teks bebas, mis. \"keluarga ke Dieng, irit\".",
        },
        tanggal_mulai: { type: "string", description: "Tanggal mulai sewa, format YYYY-MM-DD." },
        tanggal_selesai: { type: "string", description: "Tanggal selesai sewa, format YYYY-MM-DD." },
      },
    },
  },
};

export interface CariKendaraanArgs {
  city?: unknown;
  kategori?: unknown;
  transmisi?: unknown;
  maxPrice?: unknown;
  minCapacity?: unknown;
  search?: unknown;
  kebutuhan?: unknown;
  tanggal_mulai?: unknown;
  tanggal_selesai?: unknown;
}

export type BuildChatVehicleWhereResult =
  | {
      ok: true;
      where: Prisma.VehicleWhereInput;
      /** Filter yang benar-benar dipakai, untuk dijelaskan LLM bila hasil kosong. */
      filterDipakai: Record<string, unknown>;
      maxPrice?: number;
      durationDays?: number;
    }
  | { ok: false; message: string; errors: Record<string, string[]> };

/** LLM kadang mengirim angka sebagai number; parser katalog hanya membaca string. */
function toQueryString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(Math.round(value)) : undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

/** Bentuk angka longgar dari LLM: "700rb", "700.000", "Rp 700000". */
function toIntegerString(value: unknown): string | undefined {
  const raw = toQueryString(value);
  if (raw === undefined) return undefined;
  const normalized = raw.toLowerCase().replace(/^rp\.?\s*/, "").replace(/[.\s]/g, "");
  const m = /^(\d+(?:,\d+)?)(rb|ribu|k|jt|juta)?$/.exec(normalized);
  if (!m) return raw; // biarkan parser katalog yang menolak
  const base = Number(m[1].replace(",", "."));
  const mult = m[2] === "rb" || m[2] === "ribu" || m[2] === "k" ? 1_000 : m[2] ? 1_000_000 : 1;
  return String(Math.round(base * mult));
}

export function isDiyAlias(city: string): boolean {
  return DIY_ALIASES.includes(city.trim().toLowerCase().replace(/\s+/g, " "));
}

/**
 * Menyusun klausa Prisma untuk pencarian chatbot. Fungsi murni (tanpa
 * database) supaya bisa diuji seperti `vehicleQuery.test.ts`.
 *
 * Memakai ulang `parseVehicleListQuery` dan `buildVehicleWhereClause` milik
 * katalog, lalu menambahkan alias wilayah DIY dan syarat tidak bentrok dengan
 * pemesanan aktif, sama seperti cek di `POST /api/bookings`.
 */
export function buildChatVehicleWhere(
  args: CariKendaraanArgs,
  now: Date = new Date()
): BuildChatVehicleWhereResult {
  const city = toQueryString(args.city);
  const useDiyAlias = city !== undefined && isDiyAlias(city);

  const parsed = parseVehicleListQuery({
    search: toQueryString(args.search),
    city: useDiyAlias ? undefined : city,
    kategori: toQueryString(args.kategori),
    transmisi: toQueryString(args.transmisi),
    maxPrice: toIntegerString(args.maxPrice),
    minCapacity: toIntegerString(args.minCapacity),
  });

  if (!parsed.ok) {
    return { ok: false, message: parsed.message, errors: parsed.errors };
  }

  const filters = parsed.data;
  const base = buildVehicleWhereClause(filters);
  const and: Prisma.VehicleWhereInput[] = Array.isArray(base.AND)
    ? [...base.AND]
    : base.AND
      ? [base.AND]
      : [];

  const filterDipakai: Record<string, unknown> = {};
  if (filters.search) filterDipakai.search = filters.search;
  if (filters.kategori) filterDipakai.kategori = filters.kategori.join(",");
  if (filters.transmisi) filterDipakai.transmisi = filters.transmisi.join(",");
  if (filters.maxPrice !== undefined) filterDipakai.maxPrice = filters.maxPrice;
  if (filters.minCapacity !== undefined) filterDipakai.minCapacity = filters.minCapacity;

  if (useDiyAlias) {
    and.push({
      OR: DIY_REGIONS.map((region) => ({
        lokasi: { contains: region, mode: "insensitive" as const },
      })),
    });
    filterDipakai.city = `${city} (seluruh DIY: Yogyakarta, Sleman, Bantul, Kulon Progo, Gunungkidul)`;
  } else if (filters.city) {
    filterDipakai.city = filters.city;
  }

  const startRaw = toQueryString(args.tanggal_mulai);
  const endRaw = toQueryString(args.tanggal_selesai);
  let durationDays: number | undefined;

  if (startRaw !== undefined || endRaw !== undefined) {
    if (startRaw === undefined || endRaw === undefined) {
      return {
        ok: false,
        message: "Tanggal mulai dan tanggal selesai harus diisi keduanya, atau dikosongkan keduanya.",
        errors: { tanggal: ["Isi keduanya atau kosongkan keduanya."] },
      };
    }

    const start = parseDateOnlyUtc(startRaw);
    const end = parseDateOnlyUtc(endRaw);
    if (!start || !end) {
      return {
        ok: false,
        message: "Format tanggal harus YYYY-MM-DD dan merupakan tanggal yang valid.",
        errors: { tanggal: ["Format tanggal tidak valid."] },
      };
    }

    // Sama dengan POST /api/bookings: pembanding hari ini dalam UTC.
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    if (start.getTime() < todayUtc.getTime()) {
      return {
        ok: false,
        message: "Tanggal mulai sewa tidak boleh di masa lalu.",
        errors: { tanggal_mulai: ["Tanggal mulai di masa lalu."] },
      };
    }

    durationDays = calculateRentalDurationDays(start, end);
    if (durationDays < 1) {
      return {
        ok: false,
        message: "Tanggal selesai harus setelah tanggal mulai (minimal 1 hari).",
        errors: { tanggal_selesai: ["Tanggal selesai harus setelah tanggal mulai."] },
      };
    }
    if (durationDays > MAX_RENTAL_DAYS) {
      return {
        ok: false,
        message: `Durasi sewa maksimal ${MAX_RENTAL_DAYS} hari per transaksi.`,
        errors: { tanggal_selesai: [`Durasi maksimal ${MAX_RENTAL_DAYS} hari.`] },
      };
    }

    and.push({
      bookings: {
        none: {
          status_booking: { in: [...BOOKING_CONFLICT_STATUSES] },
          tanggal_mulai: { lt: end },
          tanggal_selesai: { gt: start },
        },
      },
    });
    filterDipakai.tanggal = `${startRaw} s.d. ${endRaw} (${durationDays} hari)`;
  }

  return {
    ok: true,
    where: and.length > 0 ? { AND: and } : {},
    filterDipakai,
    ...(filters.maxPrice !== undefined ? { maxPrice: filters.maxPrice } : {}),
    ...(durationDays !== undefined ? { durationDays } : {}),
  };
}

export interface ScoreInput {
  id: number;
  harga_per_hari: number;
  ratings: number[];
}

/**
 * Skor = 0,40 × semantik + 0,30 × harga + 0,30 × rating. Bila skor semantik
 * tidak tersedia, bobotnya dibagi rata ke harga dan rating.
 */
export function scoreVehicles(
  candidates: ScoreInput[],
  options: {
    maxPrice?: number;
    globalAverage: number;
    semantic?: Map<number, number>;
  }
): Map<number, number> {
  const { weights, bayesPriorCount } = CHAT_CONFIG.recommendation;
  const useSemantic = options.semantic !== undefined && options.semantic.size > 0;
  const wSem = useSemantic ? weights.semantic : 0;
  const extra = useSemantic ? 0 : weights.semantic / 2;
  const wPrice = weights.price + extra;
  const wRating = weights.rating + extra;

  const prices = candidates.map((c) => c.harga_per_hari);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);

  const scores = new Map<number, number>();
  for (const c of candidates) {
    let sPrice: number;
    if (options.maxPrice !== undefined && options.maxPrice > 0) {
      sPrice = (options.maxPrice - c.harga_per_hari) / options.maxPrice;
    } else {
      sPrice = maxP === minP ? 1 : (maxP - c.harga_per_hari) / (maxP - minP);
    }
    sPrice = Math.min(1, Math.max(0, sPrice));

    const sum = c.ratings.reduce((a, b) => a + b, 0);
    const bayes =
      (bayesPriorCount * options.globalAverage + sum) /
      (bayesPriorCount + c.ratings.length);
    const sRating = Math.min(1, Math.max(0, (bayes - 1) / 4));

    const sSem = useSemantic ? options.semantic!.get(c.id) ?? 0 : 0;

    scores.set(c.id, wSem * sSem + wPrice * sPrice + wRating * sRating);
  }
  return scores;
}

/** Deskripsi dari Host dipotong dan dibungkus supaya diperlakukan sebagai data. */
export function wrapVehicleData(deskripsi: string | null): string | null {
  if (!deskripsi) return null;
  const max = CHAT_CONFIG.recommendation.deskripsiMaxLength;
  const clean = deskripsi.replace(/<\/?vehicle_data>/gi, "").replace(/\s+/g, " ").trim();
  const cut = clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
  return `<vehicle_data>${cut}</vehicle_data>`;
}

const vehicleSelect = {
  id: true,
  merk_model: true,
  kategori: true,
  transmisi: true,
  kapasitas: true,
  lokasi: true,
  harga_per_hari: true,
  foto_url: true,
  deskripsi: true,
} as const;

async function findCandidates(where: Prisma.VehicleWhereInput) {
  return prisma.vehicle.findMany({
    where,
    select: vehicleSelect,
    orderBy: { createdAt: "desc" },
    take: CHAT_CONFIG.recommendation.candidateLimit,
  });
}

/** Hitung berapa hasil bila satu filter dilepas, untuk menjelaskan hasil kosong. */
async function diagnoseEmpty(
  args: CariKendaraanArgs,
  now: Date
): Promise<Record<string, number>> {
  const keys: (keyof CariKendaraanArgs)[] = [
    "city",
    "kategori",
    "transmisi",
    "maxPrice",
    "minCapacity",
    "search",
  ];
  const result: Record<string, number> = {};
  for (const key of keys) {
    if (toQueryString(args[key]) === undefined) continue;
    const relaxed = { ...args, [key]: undefined };
    const built = buildChatVehicleWhere(relaxed, now);
    if (!built.ok) continue;
    result[`tanpa_${key}`] = await prisma.vehicle.count({ where: built.where });
  }
  if (toQueryString(args.tanggal_mulai) !== undefined) {
    const built = buildChatVehicleWhere(
      { ...args, tanggal_mulai: undefined, tanggal_selesai: undefined },
      now
    );
    if (built.ok) {
      result.tanpa_tanggal = await prisma.vehicle.count({ where: built.where });
    }
  }
  return result;
}

/**
 * Eksekusi tool `cari_kendaraan`. Mengembalikan field ringkas saja (tanpa data
 * Host); kendaraan yang dikembalikan dicatat di konteks giliran sebagai satu-
 * satunya ID yang boleh tampil sebagai kartu.
 */
export async function executeCariKendaraan(
  args: CariKendaraanArgs,
  ctx: TurnContext
): Promise<Record<string, unknown>> {
  const now = ctx.options.now;
  const built = buildChatVehicleWhere(args, now);
  if (!built.ok) {
    return { error: built.message, detail: built.errors };
  }

  let candidates = await findCandidates(built.where);
  let toleransiBudget = false;
  let maxPrice = built.maxPrice;

  if (candidates.length === 0 && maxPrice !== undefined) {
    const tolerated = Math.round(
      maxPrice * (1 + CHAT_CONFIG.recommendation.budgetTolerance)
    );
    const retry = buildChatVehicleWhere({ ...args, maxPrice: tolerated }, now);
    if (retry.ok) {
      candidates = await findCandidates(retry.where);
      if (candidates.length > 0) {
        toleransiBudget = true;
        maxPrice = tolerated;
        ctx.allowedAmounts.add(tolerated);
      }
    }
  }

  if (built.maxPrice !== undefined) ctx.allowedAmounts.add(built.maxPrice);

  if (candidates.length === 0) {
    return {
      total: 0,
      filterDipakai: built.filterDipakai,
      jumlahJikaFilterDilepas: await diagnoseEmpty(args, now),
    };
  }

  const ids = candidates.map((c) => c.id);
  const kebutuhan = toQueryString(args.kebutuhan);
  const [ratingsMap, globalAverage, semantic] = await Promise.all([
    getVehicleRatingsMap(ids),
    getGlobalGuestAverageRating(),
    kebutuhan ? semanticScores(kebutuhan, ids) : Promise.resolve(undefined),
  ]);

  const scores = scoreVehicles(
    candidates.map((c) => ({
      id: c.id,
      harga_per_hari: c.harga_per_hari,
      ratings: ratingsMap.get(c.id) ?? [],
    })),
    {
      maxPrice,
      globalAverage: globalAverage ?? CHAT_CONFIG.recommendation.defaultGlobalRating,
      semantic,
    }
  );

  const ranked = [...candidates]
    .sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0))
    .slice(0, CHAT_CONFIG.recommendation.resultLimit);

  const vehicles: ChatVehicle[] = ranked.map((c) => {
    const { averageRating, reviewCount } = summarizeRatings(ratingsMap.get(c.id) ?? []);
    return {
      id: c.id,
      merk_model: c.merk_model,
      kategori: c.kategori,
      transmisi: c.transmisi,
      kapasitas: c.kapasitas,
      lokasi: c.lokasi,
      harga_per_hari: c.harga_per_hari,
      foto_url: c.foto_url,
      averageRating,
      reviewCount,
    };
  });
  ctx.rememberVehicles(vehicles);
  if (built.durationDays) {
    for (const v of vehicles) ctx.allowedAmounts.add(v.harga_per_hari * built.durationDays);
  }

  return {
    total: candidates.length,
    ditampilkan: vehicles.length,
    toleransiBudget,
    filterDipakai: built.filterDipakai,
    kendaraan: ranked.map((c) => {
      const v = vehicles.find((x) => x.id === c.id)!;
      return {
        id: v.id,
        merk_model: v.merk_model,
        kategori: v.kategori,
        transmisi: v.transmisi,
        kapasitas: v.kapasitas,
        lokasi: v.lokasi,
        harga_per_hari: v.harga_per_hari,
        ...(built.durationDays
          ? { total_harga: v.harga_per_hari * built.durationDays }
          : {}),
        averageRating: v.averageRating,
        reviewCount: v.reviewCount,
        skor: Math.round((scores.get(v.id) ?? 0) * 100) / 100,
        deskripsi: wrapVehicleData(c.deskripsi),
      };
    }),
  };
}
