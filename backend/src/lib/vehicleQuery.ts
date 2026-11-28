import type {
  Prisma,
  TransmissionType,
  VehicleCategory,
} from "@prisma/client";

export type VehicleSortBy =
  | "newest"
  | "price_asc"
  | "price_desc"
  | "rating_desc";

export interface ParsedVehicleListQuery {
  search?: string;
  city?: string;
  kategori?: VehicleCategory[];
  transmisi?: TransmissionType[];
  minPrice?: number;
  maxPrice?: number;
  minCapacity?: number;
  availableOnly: boolean;
  sortBy: VehicleSortBy;
}

export type ParseVehicleListQueryResult =
  | {
      ok: true;
      data: ParsedVehicleListQuery;
    }
  | {
      ok: false;
      message: string;
      errors: Record<string, string[]>;
    };

const MAX_PRICE_LIMIT = 100_000_000;
const VALID_CATEGORIES = new Set<VehicleCategory>(["MOBIL", "MOTOR"]);
const VALID_TRANSMISSIONS = new Set<TransmissionType>(["AUTOMATIC", "MANUAL"]);
const VALID_SORT_BY = new Set<VehicleSortBy>([
  "newest",
  "price_asc",
  "price_desc",
  "rating_desc",
]);

function extractSingleString(raw: unknown): string | undefined {
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === "string") {
    return raw[0].trim();
  }
  return undefined;
}

function extractEnumList<T extends string>(
  raw: unknown,
  validSet: Set<T>,
  fieldLabel: string
): { values?: T[]; error?: string } {
  if (raw === undefined) return {};

  const rawItems = Array.isArray(raw) ? raw : [raw];
  const tokens: string[] = [];

  for (const item of rawItems) {
    if (typeof item !== "string") {
      return { error: `Format filter ${fieldLabel} tidak valid.` };
    }
    for (const part of item.split(",")) {
      const trimmed = part.trim().toUpperCase();
      if (trimmed.length > 0) {
        tokens.push(trimmed);
      }
    }
  }

  if (tokens.length === 0) return {};

  const unique: T[] = [];
  for (const token of tokens) {
    if (!validSet.has(token as T)) {
      return {
        error: `Nilai ${fieldLabel} tidak valid: ${token}. Pilihan: ${Array.from(
          validSet
        ).join(", ")}.`,
      };
    }
    if (!unique.includes(token as T)) {
      unique.push(token as T);
    }
  }

  return { values: unique };
}

function parseIntParam(
  raw: unknown,
  min: number,
  max: number,
  fieldLabel: string
): { value?: number; error?: string } {
  const str = extractSingleString(raw);
  if (str === undefined || str === "") return {};

  if (!/^\d+$/.test(str)) {
    return { error: `${fieldLabel} harus berupa bilangan bulat positif.` };
  }

  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return {
      error: `${fieldLabel} harus berada di antara ${min} dan ${max}.`,
    };
  }

  return { value: num };
}

/**
 * Mem-parsing dan memvalidasi parameter query search & multi-filter
 * untuk endpoint `GET /api/vehicles`.
 */
export function parseVehicleListQuery(
  query: Record<string, unknown>
): ParseVehicleListQueryResult {
  const errors: Record<string, string[]> = {};

  const searchRaw = extractSingleString(query.search ?? query.q);
  let search: string | undefined;
  if (searchRaw && searchRaw.length > 0) {
    if (searchRaw.length > 100) {
      errors.search = ["Kata kunci pencarian maksimal 100 karakter."];
    } else {
      search = searchRaw;
    }
  }

  const cityRaw = extractSingleString(query.city ?? query.lokasi);
  let city: string | undefined;
  if (cityRaw && cityRaw.length > 0) {
    if (cityRaw.length > 100) {
      errors.city = ["Nama kota/lokasi maksimal 100 karakter."];
    } else {
      city = cityRaw;
    }
  }

  const kategoriRes = extractEnumList(
    query.kategori,
    VALID_CATEGORIES,
    "kategori"
  );
  if (kategoriRes.error) {
    errors.kategori = [kategoriRes.error];
  }

  const transmisiRes = extractEnumList(
    query.transmisi,
    VALID_TRANSMISSIONS,
    "transmisi"
  );
  if (transmisiRes.error) {
    errors.transmisi = [transmisiRes.error];
  }

  const minPriceRes = parseIntParam(
    query.minPrice,
    0,
    MAX_PRICE_LIMIT,
    "minPrice"
  );
  if (minPriceRes.error) {
    errors.minPrice = [minPriceRes.error];
  }

  const maxPriceRes = parseIntParam(
    query.maxPrice,
    0,
    MAX_PRICE_LIMIT,
    "maxPrice"
  );
  if (maxPriceRes.error) {
    errors.maxPrice = [maxPriceRes.error];
  }

  if (
    minPriceRes.value !== undefined &&
    maxPriceRes.value !== undefined &&
    minPriceRes.value > maxPriceRes.value
  ) {
    errors.minPrice = [
      ...(errors.minPrice ?? []),
      "minPrice tidak boleh lebih besar dari maxPrice.",
    ];
  }

  const minCapacityRes = parseIntParam(
    query.minCapacity ?? query.kapasitas,
    1,
    50,
    "minCapacity"
  );
  if (minCapacityRes.error) {
    errors.minCapacity = [minCapacityRes.error];
  }

  let availableOnly = true;
  const availableRaw = extractSingleString(query.availableOnly);
  if (availableRaw !== undefined && availableRaw !== "") {
    const lower = availableRaw.toLowerCase();
    if (lower === "true" || lower === "1") {
      availableOnly = true;
    } else if (lower === "false" || lower === "0") {
      availableOnly = false;
    } else {
      errors.availableOnly = [
        "availableOnly harus bernilai true/false atau 1/0.",
      ];
    }
  }

  let sortBy: VehicleSortBy = "newest";
  const sortRaw = extractSingleString(query.sortBy);
  if (sortRaw !== undefined && sortRaw !== "") {
    const lower = sortRaw.toLowerCase() as VehicleSortBy;
    if (!VALID_SORT_BY.has(lower)) {
      errors.sortBy = [
        `sortBy tidak valid. Pilihan: ${Array.from(VALID_SORT_BY).join(", ")}.`,
      ];
    } else {
      sortBy = lower;
    }
  }

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      message: "Parameter pencarian atau filter kendaraan tidak valid.",
      errors,
    };
  }

  return {
    ok: true,
    data: {
      ...(search ? { search } : {}),
      ...(city ? { city } : {}),
      ...(kategoriRes.values ? { kategori: kategoriRes.values } : {}),
      ...(transmisiRes.values ? { transmisi: transmisiRes.values } : {}),
      ...(minPriceRes.value !== undefined
        ? { minPrice: minPriceRes.value }
        : {}),
      ...(maxPriceRes.value !== undefined
        ? { maxPrice: maxPriceRes.value }
        : {}),
      ...(minCapacityRes.value !== undefined
        ? { minCapacity: minCapacityRes.value }
        : {}),
      availableOnly,
      sortBy,
    },
  };
}

/**
 * Menyusun klausa `where` Prisma secara dinamis berdasarkan filter pencarian.
 */
export function buildVehicleWhereClause(
  filters: ParsedVehicleListQuery
): Prisma.VehicleWhereInput {
  const andConditions: Prisma.VehicleWhereInput[] = [];

  if (filters.availableOnly) {
    andConditions.push({ status_ketersediaan: "AVAILABLE" });
  }

  if (filters.search) {
    andConditions.push({
      OR: [
        { merk_model: { contains: filters.search, mode: "insensitive" } },
        { lokasi: { contains: filters.search, mode: "insensitive" } },
        { deskripsi: { contains: filters.search, mode: "insensitive" } },
      ],
    });
  }

  if (filters.city) {
    andConditions.push({
      lokasi: { contains: filters.city, mode: "insensitive" },
    });
  }

  if (filters.kategori && filters.kategori.length > 0) {
    andConditions.push({
      kategori: { in: filters.kategori },
    });
  }

  if (filters.transmisi && filters.transmisi.length > 0) {
    andConditions.push({
      transmisi: { in: filters.transmisi },
    });
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    andConditions.push({
      harga_per_hari: {
        ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
        ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
      },
    });
  }

  if (filters.minCapacity !== undefined) {
    andConditions.push({
      kapasitas: { gte: filters.minCapacity },
    });
  }

  return andConditions.length > 0 ? { AND: andConditions } : {};
}

/**
 * Menentukan urutan Prisma untuk query kendaraan.
 */
export function buildVehicleOrderBy(
  sortBy: VehicleSortBy
): Prisma.VehicleOrderByWithRelationInput {
  switch (sortBy) {
    case "price_asc":
      return { harga_per_hari: "asc" };
    case "price_desc":
      return { harga_per_hari: "desc" };
    case "newest":
    case "rating_desc":
    default:
      return { createdAt: "desc" };
  }
}

/**
 * Mengurutkan daftar kendaraan yang sudah diperkaya rating berdasarkan
 * `averageRating` tertinggi (null di akhir), `reviewCount`, lalu `createdAt`.
 */
export function sortEnrichedVehiclesByRating<
  T extends {
    averageRating: number | null;
    reviewCount: number;
    createdAt: Date | string;
  }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ratingA = a.averageRating ?? -1;
    const ratingB = b.averageRating ?? -1;
    if (ratingB !== ratingA) {
      return ratingB - ratingA;
    }

    if (b.reviewCount !== a.reviewCount) {
      return b.reviewCount - a.reviewCount;
    }

    const timeA =
      a.createdAt instanceof Date
        ? a.createdAt.getTime()
        : new Date(a.createdAt).getTime();
    const timeB =
      b.createdAt instanceof Date
        ? b.createdAt.getTime()
        : new Date(b.createdAt).getTime();
    return timeB - timeA;
  });
}
