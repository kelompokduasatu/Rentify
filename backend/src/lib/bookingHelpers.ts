import { MAX_PG_INT4 } from "./vehicleHelpers";

export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MAX_RENTAL_DAYS = 90;

export const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "ONGOING",
  "COMPLETED",
  "CANCELLED",
] as const;

export const BOOKING_CONFLICT_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "ONGOING",
] as const;

export const PAYMENT_METHODS = [
  "VIRTUAL_ACCOUNT",
  "E_WALLET",
  "BANK_TRANSFER",
] as const;

export const PAYMENT_OUTCOMES = ["PAID", "FAILED"] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentOutcome = (typeof PAYMENT_OUTCOMES)[number];

/**
 * Mem-parsing string tanggal `YYYY-MM-DD` menjadi Date UTC pukul 00:00:00.000
 * serta menolak tanggal kalender yang tidak valid (mis. `2026-02-30`).
 */
export function parseDateOnlyUtc(value: string): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

/**
 * Menghitung durasi sewa dalam satuan hari penuh (`end - start`).
 */
export function calculateRentalDurationDays(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

/**
 * Menghitung total biaya sewa secara aman agar tidak melebihi batas INT4 PostgreSQL.
 */
export function calculateTotalPrice(
  hargaPerHari: number,
  durationDays: number
): number | null {
  if (
    !Number.isSafeInteger(hargaPerHari) ||
    !Number.isSafeInteger(durationDays) ||
    hargaPerHari <= 0 ||
    durationDays <= 0
  ) {
    return null;
  }

  const total = hargaPerHari * durationDays;
  if (!Number.isSafeInteger(total) || total > MAX_PG_INT4) {
    return null;
  }

  return total;
}

/**
 * Memeriksa apakah dua rentang tanggal `[startA, endA)` dan `[startB, endB)`
 * saling tumpang tindih.
 */
export function hasDateRangeOverlap(
  startA: Date,
  endA: Date,
  startB: Date,
  endB: Date
): boolean {
  return startA.getTime() < endB.getTime() && endA.getTime() > startB.getTime();
}

/**
 * Memvalidasi transisi status booking berdasarkan peran pengguna dan status saat ini.
 */
export function canTransitionBookingStatus(params: {
  currentStatus: string;
  nextStatus: "CANCELLED" | "ONGOING" | "COMPLETED";
  isGuest: boolean;
  isHost: boolean;
  isAdmin: boolean;
}):
  | { allowed: true }
  | { allowed: false; statusCode: 403 | 409; message: string } {
  const { currentStatus, nextStatus, isGuest, isHost, isAdmin } = params;

  if (currentStatus === "COMPLETED" || currentStatus === "CANCELLED") {
    return {
      allowed: false,
      statusCode: 409,
      message: `Pemesanan yang sudah berstatus ${currentStatus} tidak dapat diubah lagi.`,
    };
  }

  if (nextStatus === "CANCELLED") {
    if (!isGuest && !isHost && !isAdmin) {
      return {
        allowed: false,
        statusCode: 403,
        message: "Anda tidak memiliki izin untuk membatalkan pemesanan ini.",
      };
    }

    if (currentStatus !== "PENDING" && currentStatus !== "CONFIRMED") {
      return {
        allowed: false,
        statusCode: 409,
        message: `Pemesanan berstatus ${currentStatus} tidak dapat dibatalkan.`,
      };
    }

    return { allowed: true };
  }

  if (nextStatus === "ONGOING") {
    if (!isHost && !isAdmin) {
      return {
        allowed: false,
        statusCode: 403,
        message:
          "Hanya Host pemilik kendaraan atau Admin yang dapat memulai masa sewa (ONGOING).",
      };
    }

    if (currentStatus !== "CONFIRMED") {
      return {
        allowed: false,
        statusCode: 409,
        message:
          "Hanya pemesanan berstatus CONFIRMED yang dapat diubah ke ONGOING.",
      };
    }

    return { allowed: true };
  }

  // nextStatus === "COMPLETED"
  if (!isHost && !isAdmin) {
    return {
      allowed: false,
      statusCode: 403,
      message:
        "Hanya Host pemilik kendaraan atau Admin yang dapat menyelesaikan masa sewa (COMPLETED).",
    };
  }

  if (currentStatus !== "CONFIRMED" && currentStatus !== "ONGOING") {
    return {
      allowed: false,
      statusCode: 409,
      message:
        "Hanya pemesanan berstatus CONFIRMED atau ONGOING yang dapat diselesaikan.",
    };
  }

  return { allowed: true };
}
