export const MAX_PG_INT4 = 2147483647;

/**
 * Mem-parsing parameter ID kendaraan dari URL dan memastikan nilainya
 * bilangan bulat positif yang aman untuk kolom INT4 PostgreSQL.
 */
export function parseVehicleId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }

  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0 || id > MAX_PG_INT4) {
    return null;
  }

  return id;
}

/**
 * Menghitung rata-rata rating (dibulatkan 1 desimal) dan jumlah ulasan.
 */
export function summarizeRatings(ratings: number[]): {
  averageRating: number | null;
  reviewCount: number;
} {
  if (ratings.length === 0) {
    return { averageRating: null, reviewCount: 0 };
  }

  const sum = ratings.reduce((acc, val) => acc + val, 0);
  const averageRating = Math.round((sum / ratings.length) * 10) / 10;

  return {
    averageRating,
    reviewCount: ratings.length,
  };
}

/**
 * Memformat objek Date ke string tanggal ISO `YYYY-MM-DD` (UTC).
 */
export function formatDateOnlyUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Mengembalikan Date UTC pukul 00:00:00.000 pada hari ini.
 */
export function getStartOfTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}
