import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  calculateRentalDurationDays,
  calculateTotalPrice,
} from "../lib/bookingHelpers";
import { prisma } from "../lib/prisma";
import {
  formatReviewItem,
  isReviewReceivedByUser,
  parseUserId,
} from "../lib/reviewHelpers";
import { formatDateOnlyUtc, summarizeRatings } from "../lib/vehicleHelpers";
import { isSafeVehiclePhotoUrl } from "../lib/vehicleMedia";
import { requireAuth } from "../middleware/requireRole";
import type { AuthSession } from "../types/auth";

export const userRoutes = Router();

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter.")
    .optional(),
  phone: z
    .union([
      z
        .string()
        .trim()
        .min(8, "Nomor telepon minimal 8 karakter.")
        .max(20, "Nomor telepon maksimal 20 karakter."),
      z.literal(""),
      z.null(),
    ])
    .optional(),
  image: z
    .union([
      z
        .string()
        .trim()
        .refine(
          isSafeVehiclePhotoUrl,
          "Foto profil harus berupa URL (http/https) atau path lokal publik yang aman."
        ),
      z.literal(""),
      z.null(),
    ])
    .optional(),
});

/**
 * GET /api/users/profile
 * Mengambil profil pribadi pengguna yang sedang login beserta riwayat sewa,
 * armada (jika Host), pesanan masuk, serta ulasan diterima & diberikan.
 */
userRoutes.get("/profile", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        image: true,
        role: true,
        verificationStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
      return;
    }

    const [
      rawBookingsAsGuest,
      rawFleet,
      rawIncomingBookings,
      relatedReviews,
    ] = await Promise.all([
      prisma.booking.findMany({
        where: { guest_id: user.id },
        include: {
          vehicle: {
            include: {
              host: {
                select: {
                  id: true,
                  name: true,
                  image: true,
                  verificationStatus: true,
                },
              },
            },
          },
          payment: true,
          reviews: {
            select: {
              id: true,
              reviewer_id: true,
              rating: true,
              testimoni: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.vehicle.findMany({
        where: { host_id: user.id },
        include: {
          _count: {
            select: { bookings: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.booking.findMany({
        where: {
          vehicle: { host_id: user.id },
        },
        include: {
          vehicle: {
            select: {
              id: true,
              merk_model: true,
              foto_url: true,
              harga_per_hari: true,
              lokasi: true,
            },
          },
          guest: {
            select: {
              id: true,
              name: true,
              image: true,
              verificationStatus: true,
            },
          },
          payment: true,
          reviews: {
            select: {
              id: true,
              reviewer_id: true,
              rating: true,
              testimoni: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.review.findMany({
        where: {
          OR: [
            { reviewer_id: user.id },
            { booking: { guest_id: user.id } },
            { booking: { vehicle: { host_id: user.id } } },
          ],
        },
        include: {
          reviewer: {
            select: {
              id: true,
              name: true,
              image: true,
            },
          },
          booking: {
            select: {
              id: true,
              guest_id: true,
              vehicle: {
                select: {
                  id: true,
                  merk_model: true,
                  foto_url: true,
                  host_id: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const bookingsAsGuest = rawBookingsAsGuest.map((b) => {
      const durationDays = calculateRentalDurationDays(
        b.tanggal_mulai,
        b.tanggal_selesai
      );
      const totalHarga =
        b.payment?.jumlah_bayar ??
        calculateTotalPrice(b.vehicle.harga_per_hari, durationDays) ??
        0;
      const myReview =
        b.reviews.find((r) => r.reviewer_id === user.id) ?? null;

      return {
        ...b,
        tanggal_mulai: formatDateOnlyUtc(b.tanggal_mulai),
        tanggal_selesai: formatDateOnlyUtc(b.tanggal_selesai),
        durationDays,
        totalHarga,
        myReview,
        canReview: b.status_booking === "COMPLETED" && myReview === null,
      };
    });

    const incomingBookings = rawIncomingBookings.map((b) => {
      const durationDays = calculateRentalDurationDays(
        b.tanggal_mulai,
        b.tanggal_selesai
      );
      const totalHarga =
        b.payment?.jumlah_bayar ??
        calculateTotalPrice(b.vehicle.harga_per_hari, durationDays) ??
        0;
      const myReview =
        b.reviews.find((r) => r.reviewer_id === user.id) ?? null;

      return {
        ...b,
        tanggal_mulai: formatDateOnlyUtc(b.tanggal_mulai),
        tanggal_selesai: formatDateOnlyUtc(b.tanggal_selesai),
        durationDays,
        totalHarga,
        myReview,
        canReview: b.status_booking === "COMPLETED" && myReview === null,
      };
    });

    const fleetRatingsMap = new Map<number, number[]>();
    for (const r of relatedReviews) {
      if (
        r.booking.vehicle.host_id === user.id &&
        r.reviewer_id === r.booking.guest_id
      ) {
        const list = fleetRatingsMap.get(r.booking.vehicle.id) ?? [];
        list.push(r.rating);
        fleetRatingsMap.set(r.booking.vehicle.id, list);
      }
    }

    const fleet = rawFleet.map(({ _count, ...v }) => {
      const { averageRating, reviewCount } = summarizeRatings(
        fleetRatingsMap.get(v.id) ?? []
      );
      return {
        ...v,
        totalBookings: _count.bookings,
        averageRating,
        reviewCount,
      };
    });

    const reviewsReceived = relatedReviews
      .filter((r) => isReviewReceivedByUser(r, user.id))
      .map(formatReviewItem);

    const reviewsGiven = relatedReviews
      .filter((r) => r.reviewer_id === user.id)
      .map(formatReviewItem);

    const reputation = summarizeRatings(reviewsReceived.map((r) => r.rating));

    res.status(200).json({
      success: true,
      profile: {
        ...user,
        reputation,
        stats: {
          totalBookingsAsGuest: bookingsAsGuest.length,
          totalFleetVehicles: fleet.length,
          totalIncomingBookings: incomingBookings.length,
          reviewsReceivedCount: reviewsReceived.length,
          reviewsGivenCount: reviewsGiven.length,
        },
      },
      bookingsAsGuest,
      fleet,
      incomingBookings,
      reviewsReceived,
      reviewsGiven,
    });
  } catch (error) {
    console.error("[GET /api/users/profile]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil profil pengguna.",
    });
  }
});

/**
 * PATCH /api/users/profile
 * Memperbarui nama, nomor telepon, atau foto profil pengguna yang sedang login.
 */
userRoutes.patch("/profile", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const parsed = updateProfileSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Data pembaruan profil tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const updateData: {
    name?: string;
    phone?: string | null;
    image?: string | null;
  } = {};

  if (parsed.data.name !== undefined) {
    updateData.name = parsed.data.name;
  }
  if (parsed.data.phone !== undefined) {
    updateData.phone =
      parsed.data.phone && parsed.data.phone.length > 0
        ? parsed.data.phone
        : null;
  }
  if (parsed.data.image !== undefined) {
    updateData.image =
      parsed.data.image && parsed.data.image.length > 0
        ? parsed.data.image
        : null;
  }

  if (Object.keys(updateData).length === 0) {
    res.status(400).json({
      success: false,
      message: "Minimal satu field harus diisi untuk memperbarui profil.",
    });
    return;
  }

  try {
    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        image: true,
        role: true,
        verificationStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.status(200).json({
      success: true,
      message: "Profil berhasil diperbarui.",
      user: updated,
    });
  } catch (error) {
    console.error("[PATCH /api/users/profile]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat memperbarui profil.",
    });
  }
});

/**
 * Handler bersama untuk `GET /api/users/:id/public` dan `GET /api/users/:id`.
 * Hanya mengembalikan informasi publik (tanpa email, phone, maupun passwordHash).
 */
async function handleGetPublicProfile(req: Request, res: Response) {
  const targetUserId = parseUserId(req.params.id);
  if (!targetUserId) {
    res.status(400).json({
      success: false,
      message: "ID pengguna tidak valid.",
    });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        name: true,
        image: true,
        role: true,
        verificationStatus: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
      return;
    }

    const [vehicles, completedAsGuest, completedAsHost, rawReviews] =
      await Promise.all([
        prisma.vehicle.findMany({
          where: {
            host_id: user.id,
            status_ketersediaan: "AVAILABLE",
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.booking.findMany({
          where: {
            guest_id: user.id,
            status_booking: "COMPLETED",
          },
          select: {
            id: true,
            tanggal_mulai: true,
            tanggal_selesai: true,
            status_booking: true,
            createdAt: true,
            vehicle: {
              select: {
                id: true,
                merk_model: true,
                kategori: true,
                foto_url: true,
                lokasi: true,
                host: {
                  select: {
                    id: true,
                    name: true,
                    image: true,
                  },
                },
              },
            },
          },
          orderBy: { tanggal_selesai: "desc" },
        }),
        prisma.booking.findMany({
          where: {
            vehicle: { host_id: user.id },
            status_booking: "COMPLETED",
          },
          select: {
            id: true,
            tanggal_mulai: true,
            tanggal_selesai: true,
            status_booking: true,
            createdAt: true,
            vehicle: {
              select: {
                id: true,
                merk_model: true,
                kategori: true,
                foto_url: true,
                lokasi: true,
              },
            },
            guest: {
              select: {
                id: true,
                name: true,
                image: true,
              },
            },
          },
          orderBy: { tanggal_selesai: "desc" },
        }),
        prisma.review.findMany({
          where: {
            OR: [
              { booking: { guest_id: user.id } },
              { booking: { vehicle: { host_id: user.id } } },
            ],
          },
          include: {
            reviewer: {
              select: {
                id: true,
                name: true,
                image: true,
              },
            },
            booking: {
              select: {
                id: true,
                guest_id: true,
                vehicle: {
                  select: {
                    id: true,
                    merk_model: true,
                    foto_url: true,
                    host_id: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);

    const reviewsReceived = rawReviews
      .filter((r) => isReviewReceivedByUser(r, user.id))
      .map(formatReviewItem);

    const reputation = summarizeRatings(reviewsReceived.map((r) => r.rating));

    const vehicleRatingsMap = new Map<number, number[]>();
    for (const r of rawReviews) {
      if (
        r.booking.vehicle.host_id === user.id &&
        r.reviewer_id === r.booking.guest_id
      ) {
        const list = vehicleRatingsMap.get(r.booking.vehicle.id) ?? [];
        list.push(r.rating);
        vehicleRatingsMap.set(r.booking.vehicle.id, list);
      }
    }

    const enrichedVehicles = vehicles.map((v) => {
      const { averageRating, reviewCount } = summarizeRatings(
        vehicleRatingsMap.get(v.id) ?? []
      );
      return {
        ...v,
        averageRating,
        reviewCount,
      };
    });

    const rentalHistory = {
      asGuest: completedAsGuest.map((b) => ({
        ...b,
        tanggal_mulai: formatDateOnlyUtc(b.tanggal_mulai),
        tanggal_selesai: formatDateOnlyUtc(b.tanggal_selesai),
        durationDays: calculateRentalDurationDays(
          b.tanggal_mulai,
          b.tanggal_selesai
        ),
      })),
      asHost: completedAsHost.map((b) => ({
        ...b,
        tanggal_mulai: formatDateOnlyUtc(b.tanggal_mulai),
        tanggal_selesai: formatDateOnlyUtc(b.tanggal_selesai),
        durationDays: calculateRentalDurationDays(
          b.tanggal_mulai,
          b.tanggal_selesai
        ),
      })),
    };

    res.status(200).json({
      success: true,
      user: {
        ...user,
        reputation,
        stats: {
          totalAvailableVehicles: enrichedVehicles.length,
          completedRentalsAsGuest: rentalHistory.asGuest.length,
          completedRentalsAsHost: rentalHistory.asHost.length,
        },
      },
      vehicles: enrichedVehicles,
      rentalHistory,
      reviews: reviewsReceived,
    });
  } catch (error) {
    console.error("[GET /api/users/:id/public]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil profil publik pengguna.",
    });
  }
}

userRoutes.get("/:id/public", handleGetPublicProfile);
userRoutes.get("/:id", handleGetPublicProfile);
