import { Router } from "express";
import { z } from "zod";
import {
  calculateRentalDurationDays,
  calculateTotalPrice,
  PAYMENT_METHODS,
  PAYMENT_OUTCOMES,
} from "../lib/bookingHelpers";
import { prisma } from "../lib/prisma";
import { formatDateOnlyUtc, MAX_PG_INT4 } from "../lib/vehicleHelpers";
import { requireAuth } from "../middleware/requireRole";
import type { AuthSession } from "../types/auth";

export const paymentRoutes = Router();

export const simulatePaymentSchema = z.object({
  booking_id: z.coerce
    .number({
      required_error: "ID pemesanan wajib diisi.",
      invalid_type_error: "ID pemesanan harus berupa angka.",
    })
    .int("ID pemesanan harus berupa bilangan bulat.")
    .min(1, "ID pemesanan tidak valid.")
    .max(MAX_PG_INT4, "ID pemesanan tidak valid."),
  metode_pembayaran: z
    .enum(PAYMENT_METHODS, {
      errorMap: () => ({
        message:
          "Metode pembayaran harus VIRTUAL_ACCOUNT, E_WALLET, atau BANK_TRANSFER.",
      }),
    })
    .default("VIRTUAL_ACCOUNT"),
  outcome: z
    .enum(PAYMENT_OUTCOMES, {
      errorMap: () => ({
        message: "Outcome simulasi harus PAID atau FAILED.",
      }),
    })
    .default("PAID"),
});

class PaymentConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentConflictError";
  }
}

/**
 * POST /api/payments/simulate
 * Menjalankan simulasi pembayaran instan (dummy) untuk pemesanan berstatus PENDING.
 */
paymentRoutes.post("/simulate", requireAuth(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const parsed = simulatePaymentSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Payload simulasi pembayaran tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { booking_id, metode_pembayaran, outcome } = parsed.data;

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: booking_id },
      include: {
        vehicle: {
          select: {
            id: true,
            merk_model: true,
            harga_per_hari: true,
            status_ketersediaan: true,
            host_id: true,
          },
        },
        payment: true,
      },
    });

    if (!booking) {
      res.status(404).json({
        success: false,
        message: "Pemesanan tidak ditemukan.",
      });
      return;
    }

    if (
      booking.guest_id !== session.user.id &&
      session.user.role !== "ADMIN"
    ) {
      res.status(403).json({
        success: false,
        message:
          "Akses ditolak. Hanya penyewa pemesanan ini atau Admin yang dapat melakukan pembayaran.",
      });
      return;
    }

    if (
      booking.status_booking === "CONFIRMED" ||
      booking.payment?.status_pembayaran === "PAID"
    ) {
      res.status(409).json({
        success: false,
        message: "Pemesanan ini sudah dibayar dan terkonfirmasi.",
      });
      return;
    }

    if (booking.status_booking !== "PENDING") {
      res.status(409).json({
        success: false,
        message: "Hanya pemesanan berstatus PENDING yang dapat dibayar.",
      });
      return;
    }

    if (booking.vehicle.status_ketersediaan !== "AVAILABLE") {
      res.status(409).json({
        success: false,
        message: "Kendaraan sudah tidak tersedia untuk dikonfirmasi.",
      });
      return;
    }

    const durationDays = calculateRentalDurationDays(
      booking.tanggal_mulai,
      booking.tanggal_selesai
    );
    const jumlah_bayar = calculateTotalPrice(
      booking.vehicle.harga_per_hari,
      durationDays
    );

    if (jumlah_bayar === null) {
      res.status(400).json({
        success: false,
        message: "Kalkulasi nominal pembayaran tidak valid.",
      });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      if (outcome === "PAID") {
        const overlappingConfirmed = await tx.booking.findFirst({
          where: {
            id: { not: booking.id },
            vehicle_id: booking.vehicle_id,
            status_booking: { in: ["CONFIRMED", "ONGOING"] },
            tanggal_mulai: { lt: booking.tanggal_selesai },
            tanggal_selesai: { gt: booking.tanggal_mulai },
          },
          select: { id: true },
        });

        if (overlappingConfirmed) {
          throw new PaymentConflictError(
            "Jadwal kendaraan ini baru saja dikonfirmasi untuk pemesanan lain."
          );
        }
      }

      const payment = await tx.payment.upsert({
        where: { booking_id: booking.id },
        create: {
          booking_id: booking.id,
          jumlah_bayar,
          status_pembayaran: outcome,
        },
        update: {
          jumlah_bayar,
          status_pembayaran: outcome,
        },
      });

      const updatedStatus =
        outcome === "PAID"
          ? (
              await tx.booking.update({
                where: { id: booking.id },
                data: { status_booking: "CONFIRMED" },
                select: { status_booking: true },
              })
            ).status_booking
          : booking.status_booking;

      return { payment, status_booking: updatedStatus };
    });

    const bookingSummary = {
      id: booking.id,
      status_booking: result.status_booking,
      tanggal_mulai: formatDateOnlyUtc(booking.tanggal_mulai),
      tanggal_selesai: formatDateOnlyUtc(booking.tanggal_selesai),
      durationDays,
      totalHarga: jumlah_bayar,
    };

    const paymentPayload = {
      ...result.payment,
      metode_pembayaran,
    };

    if (outcome === "FAILED") {
      res.status(402).json({
        success: false,
        message:
          "Simulasi pembayaran gagal. Pemesanan tetap berstatus PENDING.",
        payment: paymentPayload,
        booking: bookingSummary,
      });
      return;
    }

    res.status(200).json({
      success: true,
      message:
        "Simulasi pembayaran berhasil. Pemesanan Anda telah terkonfirmasi.",
      payment: paymentPayload,
      booking: bookingSummary,
    });
  } catch (error) {
    if (error instanceof PaymentConflictError) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("[POST /api/payments/simulate]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat memproses pembayaran.",
    });
  }
});
