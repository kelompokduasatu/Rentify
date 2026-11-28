import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  determineReviewContext,
  formatReviewItem,
  isReviewReceivedByUser,
  MAX_RATING,
  MAX_TESTIMONI_LENGTH,
  MIN_RATING,
  MIN_TESTIMONI_LENGTH,
  parseUserId,
} from "../lib/reviewHelpers";
import {
  MAX_PG_INT4,
  parseVehicleId,
  summarizeRatings,
} from "../lib/vehicleHelpers";
import { requireAuth } from "../middleware/requireRole";
import type { AuthSession } from "../types/auth";

export const reviewRoutes = Router();

export const createReviewSchema = z.object({
  booking_id: z.coerce
    .number({
      required_error: "ID pemesanan wajib diisi.",
      invalid_type_error: "ID pemesanan harus berupa angka.",
    })
    .int("ID pemesanan harus berupa bilangan bulat.")
    .min(1, "ID pemesanan tidak valid.")
    .max(MAX_PG_INT4, "ID pemesanan tidak valid."),
  rating: z.coerce
    .number({
      required_error: "Rating wajib diisi.",
      invalid_type_error: "Rating harus berupa angka.",
    })
    .int("Rating harus berupa bilangan bulat.")
    .min(MIN_RATING, `Rating minimal ${MIN_RATING} bintang.`)
    .max(MAX_RATING, `Rating maksimal ${MAX_RATING} bintang.`),
  testimoni: z
    .string({ required_error: "Testimoni wajib diisi." })
    .trim()
    .min(
      MIN_TESTIMONI_LENGTH,
      `Testimoni minimal ${MIN_TESTIMONI_LENGTH} karakter.`
    )
    .max(
      MAX_TESTIMONI_LENGTH,
      `Testimoni maksimal ${MAX_TESTIMONI_LENGTH} karakter.`
    ),
});

export const listReviewsQuerySchema = z.object({
  vehicle_id: z.string().trim().optional(),
  user_id: z.string().trim().optional(),
  reviewer_id: z.string().trim().optional(),
});

/**
 * POST /api/reviews
 * Menambahkan ulasan & rating untuk booking yang berstatus COMPLETED.
 */
reviewRoutes.post("/", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const parsed = createReviewSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Data ulasan tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { booking_id, rating, testimoni } = parsed.data;

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: booking_id },
      include: {
        vehicle: {
          select: {
            id: true,
            host_id: true,
            merk_model: true,
            foto_url: true,
          },
        },
      },
    });

    if (!booking) {
      res.status(404).json({
        success: false,
        message: "Pemesanan tidak ditemukan.",
      });
      return;
    }

    const ctx = determineReviewContext({
      reviewerId: session.user.id,
      bookingStatus: booking.status_booking,
      guestId: booking.guest_id,
      hostId: booking.vehicle.host_id,
    });

    if (!ctx.ok) {
      res.status(ctx.statusCode).json({
        success: false,
        message: ctx.message,
      });
      return;
    }

    const existingReview = await prisma.review.findFirst({
      where: {
        booking_id,
        reviewer_id: session.user.id,
      },
      select: { id: true },
    });

    if (existingReview) {
      res.status(409).json({
        success: false,
        message: "Anda sudah memberikan ulasan untuk pemesanan ini.",
      });
      return;
    }

    const created = await prisma.review.create({
      data: {
        booking_id,
        reviewer_id: session.user.id,
        rating,
        testimoni,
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
    });

    res.status(201).json({
      success: true,
      message: "Ulasan dan rating berhasil dikirim.",
      review: formatReviewItem(created),
    });
  } catch (error) {
    console.error("[POST /api/reviews]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat menyimpan ulasan.",
    });
  }
});

/**
 * GET /api/reviews
 * Mengambil daftar ulasan publik berdasarkan filter vehicle_id, user_id, atau reviewer_id.
 */
reviewRoutes.get("/", async (req, res) => {
  const parsedQuery = listReviewsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Parameter pencarian ulasan tidak valid.",
      errors: parsedQuery.error.flatten().fieldErrors,
    });
    return;
  }

  const { vehicle_id, user_id, reviewer_id } = parsedQuery.data;
  const errors: Record<string, string[]> = {};

  let parsedVehicleId: number | null = null;
  if (vehicle_id !== undefined && vehicle_id !== "") {
    parsedVehicleId = parseVehicleId(vehicle_id);
    if (parsedVehicleId === null) {
      errors.vehicle_id = ["ID kendaraan tidak valid."];
    }
  }

  let parsedUserId: string | null = null;
  if (user_id !== undefined && user_id !== "") {
    parsedUserId = parseUserId(user_id);
    if (parsedUserId === null) {
      errors.user_id = ["ID pengguna tidak valid."];
    }
  }

  let parsedReviewerId: string | null = null;
  if (reviewer_id !== undefined && reviewer_id !== "") {
    parsedReviewerId = parseUserId(reviewer_id);
    if (parsedReviewerId === null) {
      errors.reviewer_id = ["ID reviewer tidak valid."];
    }
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json({
      success: false,
      message: "Parameter pencarian ulasan tidak valid.",
      errors,
    });
    return;
  }

  const andConditions: Prisma.ReviewWhereInput[] = [];
  if (parsedVehicleId !== null) {
    andConditions.push({ booking: { vehicle_id: parsedVehicleId } });
  }
  if (parsedUserId !== null) {
    andConditions.push({
      OR: [
        { booking: { guest_id: parsedUserId } },
        { booking: { vehicle: { host_id: parsedUserId } } },
      ],
    });
  }
  if (parsedReviewerId !== null) {
    andConditions.push({ reviewer_id: parsedReviewerId });
  }

  try {
    const rawReviews = await prisma.review.findMany({
      where: andConditions.length > 0 ? { AND: andConditions } : {},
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
      orderBy: {
        createdAt: "desc",
      },
    });

    const filtered = rawReviews.filter((r) => {
      if (parsedVehicleId !== null && r.reviewer_id !== r.booking.guest_id) {
        return false;
      }
      if (parsedUserId !== null && !isReviewReceivedByUser(r, parsedUserId)) {
        return false;
      }
      return true;
    });

    const formatted = filtered.map(formatReviewItem);
    const summary = summarizeRatings(formatted.map((r) => r.rating));

    res.status(200).json({
      success: true,
      total: formatted.length,
      summary,
      reviews: formatted,
    });
  } catch (error) {
    console.error("[GET /api/reviews]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil daftar ulasan.",
    });
  }
});
