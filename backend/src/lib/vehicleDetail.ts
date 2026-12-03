import { prisma } from "./prisma";
import {
  formatDateOnlyUtc,
  getStartOfTodayUtc,
  summarizeRatings,
} from "./vehicleHelpers";

const ACTIVE_BOOKING_STATUSES = ["PENDING", "CONFIRMED", "ONGOING"] as const;

/**
 * Detail lengkap 1 kendaraan untuk halaman `/vehicles/[id]`: profil reputasi
 * Host, daftar ulasan Guest, dan jadwal terpakai. Mengembalikan `null` bila
 * kendaraan tidak ada.
 *
 * Dipakai bersama oleh `GET /api/vehicles/:id` dan tool chatbot
 * `get_vehicle_details` (yang membuang data Host sebelum dikirim ke LLM).
 */
export async function getVehicleDetail(vehicleId: number) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    include: {
      host: {
        select: {
          id: true,
          name: true,
          image: true,
          verificationStatus: true,
          createdAt: true,
        },
      },
    },
  });

  if (!vehicle) return null;

  const [rawVehicleReviews, totalVehicles, rawHostReviews, rawBookings] =
    await Promise.all([
      prisma.review.findMany({
        where: {
          booking: {
            vehicle_id: vehicleId,
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          rating: true,
          testimoni: true,
          createdAt: true,
          reviewer_id: true,
          reviewer: {
            select: {
              id: true,
              name: true,
              image: true,
            },
          },
          booking: {
            select: {
              guest_id: true,
            },
          },
        },
      }),
      prisma.vehicle.count({
        where: {
          host_id: vehicle.host_id,
          status_ketersediaan: "AVAILABLE",
        },
      }),
      prisma.review.findMany({
        where: {
          booking: {
            vehicle: {
              host_id: vehicle.host_id,
            },
          },
        },
        select: {
          rating: true,
          reviewer_id: true,
          booking: {
            select: {
              guest_id: true,
            },
          },
        },
      }),
      prisma.booking.findMany({
        where: {
          vehicle_id: vehicleId,
          status_booking: {
            in: [...ACTIVE_BOOKING_STATUSES],
          },
          tanggal_selesai: {
            gte: getStartOfTodayUtc(),
          },
        },
        select: {
          tanggal_mulai: true,
          tanggal_selesai: true,
          status_booking: true,
        },
        orderBy: {
          tanggal_mulai: "asc",
        },
      }),
    ]);

  const guestVehicleReviews = rawVehicleReviews
    .filter((r) => r.reviewer_id === r.booking.guest_id)
    .map((r) => ({
      id: r.id,
      rating: r.rating,
      testimoni: r.testimoni,
      createdAt: r.createdAt,
      reviewer: r.reviewer,
    }));

  const vehicleStats = summarizeRatings(
    guestVehicleReviews.map((r) => r.rating)
  );

  const hostStats = summarizeRatings(
    rawHostReviews
      .filter((r) => r.reviewer_id === r.booking.guest_id)
      .map((r) => r.rating)
  );

  const bookedDates = rawBookings.map((b) => ({
    tanggal_mulai: formatDateOnlyUtc(b.tanggal_mulai),
    tanggal_selesai: formatDateOnlyUtc(b.tanggal_selesai),
    status_booking: b.status_booking,
  }));

  return {
    ...vehicle,
    averageRating: vehicleStats.averageRating,
    reviewCount: vehicleStats.reviewCount,
    host: {
      ...vehicle.host,
      totalVehicles,
      averageRating: hostStats.averageRating,
      reviewCount: hostStats.reviewCount,
    },
    reviews: guestVehicleReviews,
    bookedDates,
  };
}
