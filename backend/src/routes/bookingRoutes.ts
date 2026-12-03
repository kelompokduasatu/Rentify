import { Router } from "express";
import { z } from "zod";
import {
  BOOKING_CONFLICT_STATUSES,
  BOOKING_STATUSES,
  calculateRentalDurationDays,
  calculateTotalPrice,
  canTransitionBookingStatus,
  MAX_RENTAL_DAYS,
  parseDateOnlyUtc,
} from "../lib/bookingHelpers";
import { prisma } from "../lib/prisma";
import {
  formatDateOnlyUtc,
  getStartOfTodayUtc,
  MAX_PG_INT4,
  parseVehicleId,
} from "../lib/vehicleHelpers";
import { requireAuth } from "../middleware/requireRole";
import type { AuthSession } from "../types/auth";
import { conditionPhotoRoutes } from "./conditionPhotoRoutes";

export const bookingRoutes = Router();
bookingRoutes.use("/:id/condition-photos", conditionPhotoRoutes);

export const createBookingSchema = z.object({
  vehicle_id: z.coerce
    .number({
      required_error: "ID kendaraan wajib diisi.",
      invalid_type_error: "ID kendaraan harus berupa angka.",
    })
    .int("ID kendaraan harus berupa bilangan bulat.")
    .min(1, "ID kendaraan tidak valid.")
    .max(MAX_PG_INT4, "ID kendaraan tidak valid."),
  tanggal_mulai: z
    .string({ required_error: "Tanggal mulai sewa wajib diisi." })
    .trim()
    .min(1, "Tanggal mulai sewa wajib diisi."),
  tanggal_selesai: z
    .string({ required_error: "Tanggal selesai sewa wajib diisi." })
    .trim()
    .min(1, "Tanggal selesai sewa wajib diisi."),
});

export const updateBookingStatusSchema = z.object({
  status_booking: z.enum(["CANCELLED", "ONGOING", "COMPLETED"], {
    errorMap: () => ({
      message: "Status pemesanan harus CANCELLED, ONGOING, atau COMPLETED.",
    }),
  }),
});

export const listBookingsQuerySchema = z.object({
  role: z
    .enum(["guest", "host", "all"], {
      errorMap: () => ({ message: "Parameter role harus guest, host, atau all." }),
    })
    .default("guest"),
  status: z
    .enum(BOOKING_STATUSES, {
      errorMap: () => ({
        message:
          "Status harus salah satu dari PENDING, CONFIRMED, ONGOING, COMPLETED, atau CANCELLED.",
      }),
    })
    .optional(),
});

class BookingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingConflictError";
  }
}

interface SerializableBooking {
  id: number;
  guest_id: string;
  vehicle_id: number;
  tanggal_mulai: Date;
  tanggal_selesai: Date;
  status_booking: string;
  createdAt: Date;
  updatedAt: Date;
  vehicle: {
    harga_per_hari: number;
    [key: string]: unknown;
  };
  payment?: {
    jumlah_bayar: number;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

function serializeBooking<T extends SerializableBooking>(booking: T) {
  const durationDays = calculateRentalDurationDays(
    booking.tanggal_mulai,
    booking.tanggal_selesai
  );
  const totalHarga =
    booking.payment?.jumlah_bayar ??
    calculateTotalPrice(booking.vehicle.harga_per_hari, durationDays) ??
    0;

  return {
    ...booking,
    tanggal_mulai: formatDateOnlyUtc(booking.tanggal_mulai),
    tanggal_selesai: formatDateOnlyUtc(booking.tanggal_selesai),
    durationDays,
    totalHarga,
  };
}

/**
 * POST /api/bookings
 * Membuat reservasi sewa kendaraan baru (status awal PENDING) dengan validasi
 * rentang tanggal, anti double-booking, dan kalkulasi total tarif.
 */
bookingRoutes.post("/", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const parsed = createBookingSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Data pemesanan tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { vehicle_id, tanggal_mulai, tanggal_selesai } = parsed.data;
  const startDate = parseDateOnlyUtc(tanggal_mulai);
  const endDate = parseDateOnlyUtc(tanggal_selesai);

  if (!startDate || !endDate) {
    res.status(400).json({
      success: false,
      message: "Format tanggal harus YYYY-MM-DD dan merupakan tanggal kalender yang valid.",
      errors: {
        ...(!startDate ? { tanggal_mulai: ["Tanggal mulai tidak valid."] } : {}),
        ...(!endDate ? { tanggal_selesai: ["Tanggal selesai tidak valid."] } : {}),
      },
    });
    return;
  }

  const todayUtc = getStartOfTodayUtc();
  if (startDate.getTime() < todayUtc.getTime()) {
    res.status(400).json({
      success: false,
      message: "Tanggal mulai sewa tidak boleh di masa lalu.",
      errors: {
        tanggal_mulai: ["Tanggal mulai sewa tidak boleh di masa lalu."],
      },
    });
    return;
  }

  const durationDays = calculateRentalDurationDays(startDate, endDate);
  if (durationDays < 1) {
    res.status(400).json({
      success: false,
      message: "Tanggal selesai sewa harus setelah tanggal mulai sewa (minimal 1 hari).",
      errors: {
        tanggal_selesai: [
          "Tanggal selesai sewa harus setelah tanggal mulai sewa.",
        ],
      },
    });
    return;
  }

  if (durationDays > MAX_RENTAL_DAYS) {
    res.status(400).json({
      success: false,
      message: `Durasi sewa maksimal ${MAX_RENTAL_DAYS} hari per transaksi.`,
      errors: {
        tanggal_selesai: [
          `Durasi sewa maksimal ${MAX_RENTAL_DAYS} hari per transaksi.`,
        ],
      },
    });
    return;
  }

  try {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicle_id },
      select: {
        id: true,
        host_id: true,
        harga_per_hari: true,
        status_ketersediaan: true,
      },
    });

    if (!vehicle) {
      res.status(404).json({
        success: false,
        message: "Kendaraan tidak ditemukan.",
      });
      return;
    }

    if (vehicle.status_ketersediaan !== "AVAILABLE") {
      res.status(409).json({
        success: false,
        message: "Kendaraan saat ini sedang tidak tersedia untuk disewa.",
      });
      return;
    }

    if (vehicle.host_id === session.user.id) {
      res.status(403).json({
        success: false,
        message: "Host tidak dapat menyewa kendaraannya sendiri.",
      });
      return;
    }

    const totalHarga = calculateTotalPrice(vehicle.harga_per_hari, durationDays);
    if (totalHarga === null) {
      res.status(400).json({
        success: false,
        message: "Total biaya sewa melebihi batas maksimum yang diizinkan.",
      });
      return;
    }

    const createdBooking = await prisma.$transaction(async (tx) => {
      const conflictingBooking = await tx.booking.findFirst({
        where: {
          vehicle_id,
          status_booking: {
            in: [...BOOKING_CONFLICT_STATUSES],
          },
          tanggal_mulai: { lt: endDate },
          tanggal_selesai: { gt: startDate },
        },
        select: { id: true },
      });

      if (conflictingBooking) {
        throw new BookingConflictError(
          "Tanggal sewa yang dipilih bentrok dengan pemesanan lain. Silakan pilih tanggal lain."
        );
      }

      return tx.booking.create({
        data: {
          guest_id: session.user.id,
          vehicle_id,
          tanggal_mulai: startDate,
          tanggal_selesai: endDate,
          status_booking: "PENDING",
        },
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
        },
      });
    });

    res.status(201).json({
      success: true,
      message:
        "Reservasi berhasil dibuat. Silakan lanjutkan ke simulasi pembayaran.",
      booking: serializeBooking(createdBooking),
    });
  } catch (error) {
    if (error instanceof BookingConflictError) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("[POST /api/bookings]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat membuat pemesanan.",
    });
  }
});

/**
 * GET /api/bookings
 * Mengambil daftar pemesanan milik pengguna sebagai Guest, Host, atau keduanya.
 */
bookingRoutes.get("/", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const parsedQuery = listBookingsQuerySchema.safeParse(req.query);

  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Parameter daftar pemesanan tidak valid.",
      errors: parsedQuery.error.flatten().fieldErrors,
    });
    return;
  }

  const { role, status } = parsedQuery.data;

  const ownerFilter =
    role === "host"
      ? { vehicle: { host_id: session.user.id } }
      : role === "all"
        ? {
            OR: [
              { guest_id: session.user.id },
              { vehicle: { host_id: session.user.id } },
            ],
          }
        : { guest_id: session.user.id };

  try {
    const bookings = await prisma.booking.findMany({
      where: {
        ...ownerFilter,
        ...(status ? { status_booking: status } : {}),
      },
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
        guest: {
          select: {
            id: true,
            name: true,
            image: true,
          },
        },
        payment: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const serialized = bookings.map(serializeBooking);

    res.status(200).json({
      success: true,
      total: serialized.length,
      bookings: serialized,
    });
  } catch (error) {
    console.error("[GET /api/bookings]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil daftar pemesanan.",
    });
  }
});

/**
 * GET /api/bookings/:id
 * Mengambil detail satu pemesanan untuk Guest penyewa, Host pemilik kendaraan, atau Admin.
 */
bookingRoutes.get("/:id", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const bookingId = parseVehicleId(req.params.id);

  if (bookingId === null) {
    res.status(400).json({
      success: false,
      message: "ID pemesanan tidak valid.",
    });
    return;
  }

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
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
        guest: {
          select: {
            id: true,
            name: true,
            image: true,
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
    });

    if (!booking) {
      res.status(404).json({
        success: false,
        message: "Pemesanan tidak ditemukan.",
      });
      return;
    }

    const isAllowed =
      booking.guest_id === session.user.id ||
      booking.vehicle.host_id === session.user.id ||
      session.user.role === "ADMIN";

    if (!isAllowed) {
      res.status(403).json({
        success: false,
        message: "Akses ditolak. Anda tidak terlibat dalam pemesanan ini.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      booking: serializeBooking(booking),
    });
  } catch (error) {
    console.error("[GET /api/bookings/:id]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil detail pemesanan.",
    });
  }
});

/**
 * PATCH /api/bookings/:id/status
 * Memperbarui status pemesanan (CANCELLED oleh Guest/Host/Admin,
 * atau ONGOING/COMPLETED oleh Host/Admin).
 */
bookingRoutes.patch("/:id/status", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const bookingId = parseVehicleId(req.params.id);

  if (bookingId === null) {
    res.status(400).json({
      success: false,
      message: "ID pemesanan tidak valid.",
    });
    return;
  }

  const parsed = updateBookingStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Payload pembaruan status pemesanan tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const existing = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        vehicle: {
          select: {
            host_id: true,
            harga_per_hari: true,
          },
        },
      },
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Pemesanan tidak ditemukan.",
      });
      return;
    }

    const transition = canTransitionBookingStatus({
      currentStatus: existing.status_booking,
      nextStatus: parsed.data.status_booking,
      isGuest: existing.guest_id === session.user.id,
      isHost: existing.vehicle.host_id === session.user.id,
      isAdmin: session.user.role === "ADMIN",
    });

    if (!transition.allowed) {
      res.status(transition.statusCode).json({
        success: false,
        message: transition.message,
      });
      return;
    }

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status_booking: parsed.data.status_booking,
      },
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
      },
    });

    res.status(200).json({
      success: true,
      message: "Status pemesanan berhasil diperbarui.",
      booking: serializeBooking(updated),
    });
  } catch (error) {
    console.error("[PATCH /api/bookings/:id/status]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat memperbarui status pemesanan.",
    });
  }
});
