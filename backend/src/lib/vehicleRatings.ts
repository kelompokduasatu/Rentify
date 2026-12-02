import { prisma } from "./prisma";

/**
 * Mengambil ringkasan rating (averageRating & reviewCount) dari ulasan Guest
 * untuk sekumpulan ID kendaraan dalam satu query.
 *
 * Dipakai bersama oleh `vehicleRoutes.ts` dan tool chatbot `cari_kendaraan`.
 */
export async function getVehicleRatingsMap(vehicleIds: number[]) {
  const ratingsByVehicle = new Map<number, number[]>();
  if (vehicleIds.length === 0) {
    return ratingsByVehicle;
  }

  const reviews = await prisma.review.findMany({
    where: {
      booking: {
        vehicle_id: { in: vehicleIds },
      },
    },
    select: {
      rating: true,
      reviewer_id: true,
      booking: {
        select: {
          vehicle_id: true,
          guest_id: true,
        },
      },
    },
  });

  for (const r of reviews) {
    // Hanya hitung ulasan yang diberikan oleh Guest terhadap transaksi sewa
    if (r.reviewer_id !== r.booking.guest_id) continue;
    const list = ratingsByVehicle.get(r.booking.vehicle_id) ?? [];
    list.push(r.rating);
    ratingsByVehicle.set(r.booking.vehicle_id, list);
  }

  return ratingsByVehicle;
}

/**
 * Rata-rata rating seluruh ulasan Guest di platform, dipakai sebagai prior
 * rata-rata Bayes pada skor rekomendasi chatbot. `null` bila belum ada ulasan.
 */
export async function getGlobalGuestAverageRating(): Promise<number | null> {
  const rows = await prisma.$queryRaw<{ avg: number | null }[]>`
    SELECT AVG(r.rating)::float8 AS avg
    FROM reviews r
    JOIN bookings b ON b.id = r.booking_id
    WHERE r.reviewer_id = b.guest_id
  `;
  const avg = rows[0]?.avg;
  return typeof avg === "number" && Number.isFinite(avg) ? avg : null;
}
