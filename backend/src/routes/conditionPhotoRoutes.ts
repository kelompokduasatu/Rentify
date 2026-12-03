import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { parseAndValidateImageBase64 } from "../lib/vehicleMedia";
import { parseVehicleId } from "../lib/vehicleHelpers";
import { requireAuth } from "../middleware/requireRole";
import type { AuthSession } from "../types/auth";

const phaseSchema = z.enum(["CHECK_IN", "CHECK_OUT"]);
const angleSchema = z.enum(["FRONT", "REAR", "LEFT", "RIGHT", "INTERIOR"]);
const coordinatesSchema = z.object({ phase: phaseSchema, angle: angleSchema });
const bodySchema = z.object({ imageBase64: z.string().min(1) });
const allowedContentTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const photoFields = { tipe_laporan: true, angle: true, updatedAt: true } as const;

export const conditionPhotoRoutes = Router({ mergeParams: true });

function fail(res: Response, status: number, message: string) {
  res.status(status).json({ success: false, message });
}

conditionPhotoRoutes.use(requireAuth());
conditionPhotoRoutes.use(async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  const session = res.locals.session as AuthSession;
  const id = parseVehicleId(req.params.id);
  if (id === null) return fail(res, 400, "ID pemesanan tidak valid.");
  try {
    const booking = await prisma.booking.findFirst({
      where: {
        id,
        OR: [{ guest_id: session.user.id }, { vehicle: { host_id: session.user.id } }],
      },
      select: { id: true },
    });
    if (!booking) return fail(res, 404, "Pemesanan tidak ditemukan.");
    res.locals.conditionBookingId = booking.id;
    next();
  } catch (error) {
    next(error);
  }
});

conditionPhotoRoutes.get("/", async (_req, res, next) => {
  try {
    const photos = await prisma.conditionReport.findMany({
      where: {
        booking_id: res.locals.conditionBookingId,
        tipe_laporan: { in: phaseSchema.options },
        angle: { in: angleSchema.options },
        content_type: { not: null },
      },
      select: photoFields,
    });
    res.json({ success: true, photos });
  } catch (error) {
    next(error);
  }
});

conditionPhotoRoutes.get("/:phase/:angle", async (req, res, next) => {
  const coordinates = coordinatesSchema.safeParse(req.params);
  if (!coordinates.success) return fail(res, 400, "Sudut atau tahap foto tidak valid.");
  const { phase, angle } = coordinates.data;
  try {
    const report = await prisma.conditionReport.findUnique({
      where: {
        booking_id_tipe_laporan_angle: {
          booking_id: res.locals.conditionBookingId, tipe_laporan: phase, angle,
        },
      },
      select: { content_type: true, photo: true },
    });
    if (!report?.photo || !report.content_type || !allowedContentTypes.has(report.content_type)) {
      return fail(res, 404, "Foto kondisi tidak ditemukan.");
    }
    res.set("X-Content-Type-Options", "nosniff");
    res.type(report.content_type).send(Buffer.from(report.photo));
  } catch (error) {
    next(error);
  }
});

conditionPhotoRoutes.put("/:phase/:angle", async (req, res, next) => {
  const coordinates = coordinatesSchema.safeParse(req.params);
  const body = bodySchema.safeParse(req.body);
  if (!coordinates.success || !body.success) return fail(res, 400, "Data foto kondisi tidak valid.");
  const image = parseAndValidateImageBase64(body.data.imageBase64);
  if (!image.ok) return fail(res, 400, image.message);

  const { phase, angle } = coordinates.data;
  const bookingId: number = res.locals.conditionBookingId;
  const { user } = res.locals.session as AuthSession;
  const expectedStatus = phase === "CHECK_IN" ? "CONFIRMED" : "ONGOING";
  try {
    const photo = await prisma.$transaction(async (tx) => {
      // Serialize photo writes with status changes on the same booking.
      const [booking] = await tx.$queryRaw<{ status_booking: string }[]>`
        SELECT b.status_booking
        FROM bookings AS b JOIN vehicles AS v ON b.vehicle_id = v.id
        WHERE b.id = ${bookingId} AND (b.guest_id = ${user.id} OR v.host_id = ${user.id})
        FOR UPDATE OF b
      `;
      if (booking?.status_booking !== expectedStatus) return null;
      const key = { booking_id: bookingId, tipe_laporan: phase, angle };
      const data = { content_type: image.mimeType, photo: new Uint8Array(image.buffer) };
      return tx.conditionReport.upsert({
        where: { booking_id_tipe_laporan_angle: key },
        create: { ...key, ...data, foto_url: `/api/bookings/${bookingId}/condition-photos/${phase}/${angle}` },
        update: data,
        select: photoFields,
      });
    });
    if (!photo) return fail(res, 409, "Tahap foto ini sudah tidak bisa diubah. Muat ulang detail sewa.");
    res.json({ success: true, photo });
  } catch (error) {
    next(error);
  }
});
