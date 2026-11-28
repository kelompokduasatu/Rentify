export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MIN_TESTIMONI_LENGTH = 5;
export const MAX_TESTIMONI_LENGTH = 1000;

export type ReviewDirection = "GUEST_TO_HOST" | "HOST_TO_GUEST";

export interface RawReviewRecord {
  id: number;
  booking_id: number;
  reviewer_id: string;
  rating: number;
  testimoni: string;
  createdAt: Date;
  reviewer: {
    id: string;
    name: string | null;
    image: string | null;
  };
  booking: {
    id: number;
    guest_id: string;
    vehicle: {
      id: number;
      merk_model: string;
      foto_url: string;
      host_id: string;
    };
  };
}

/**
 * Mem-parsing parameter ID pengguna (CUID / alphanumeric) dari URL.
 */
export function parseUserId(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;

  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 64) {
    return null;
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return null;
  }

  return trimmed;
}

/**
 * Menentukan arah ulasan dan memvalidasi kelayakan reviewer terhadap status booking.
 */
export function determineReviewContext(params: {
  reviewerId: string;
  bookingStatus: string;
  guestId: string;
  hostId: string;
}):
  | {
      ok: true;
      direction: ReviewDirection;
      targetUserId: string;
    }
  | {
      ok: false;
      statusCode: 403 | 409;
      message: string;
    } {
  const { reviewerId, bookingStatus, guestId, hostId } = params;

  if (bookingStatus !== "COMPLETED") {
    return {
      ok: false,
      statusCode: 409,
      message:
        "Ulasan hanya dapat diberikan setelah masa sewa selesai (COMPLETED).",
    };
  }

  if (reviewerId === guestId) {
    return {
      ok: true,
      direction: "GUEST_TO_HOST",
      targetUserId: hostId,
    };
  }

  if (reviewerId === hostId) {
    return {
      ok: true,
      direction: "HOST_TO_GUEST",
      targetUserId: guestId,
    };
  }

  return {
    ok: false,
    statusCode: 403,
    message:
      "Akses ditolak. Hanya penyewa atau pemilik kendaraan pada pemesanan ini yang dapat memberikan ulasan.",
  };
}

/**
 * Menentukan arah ulasan berdasarkan apakah reviewer adalah Guest pada booking terkait.
 */
export function getReviewDirection(review: {
  reviewer_id: string;
  booking: {
    guest_id: string;
    vehicle: {
      host_id: string;
    };
  };
}): ReviewDirection {
  return review.reviewer_id === review.booking.guest_id
    ? "GUEST_TO_HOST"
    : "HOST_TO_GUEST";
}

/**
 * Memeriksa apakah sebuah ulasan ditujukan (diterima) oleh `targetUserId`.
 */
export function isReviewReceivedByUser(
  review: {
    reviewer_id: string;
    booking: {
      guest_id: string;
      vehicle: {
        host_id: string;
      };
    };
  },
  targetUserId: string
): boolean {
  const isGuestToHost =
    review.booking.vehicle.host_id === targetUserId &&
    review.reviewer_id === review.booking.guest_id;

  const isHostToGuest =
    review.booking.guest_id === targetUserId &&
    review.reviewer_id === review.booking.vehicle.host_id;

  return isGuestToHost || isHostToGuest;
}

/**
 * Memformat record Review Prisma menjadi payload API yang konsisten.
 */
export function formatReviewItem(review: RawReviewRecord) {
  const direction = getReviewDirection(review);
  const targetUserId =
    direction === "GUEST_TO_HOST"
      ? review.booking.vehicle.host_id
      : review.booking.guest_id;

  return {
    id: review.id,
    booking_id: review.booking_id,
    rating: review.rating,
    testimoni: review.testimoni,
    direction,
    targetUserId,
    createdAt: review.createdAt,
    reviewer: {
      id: review.reviewer.id,
      name: review.reviewer.name,
      image: review.reviewer.image,
    },
    vehicle: {
      id: review.booking.vehicle.id,
      merk_model: review.booking.vehicle.merk_model,
      foto_url: review.booking.vehicle.foto_url,
    },
  };
}
