import { Router, type Response } from "express";
import { z } from "zod";
import { damageComparisonSchema } from "../lib/damageComparison";
import { damageComparisonPrompt } from "../lib/damageComparisonPrompt";
import { createGeminiPhotoComparer } from "../lib/damageGemini";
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
const activeComparisons = new Set<string>();

export const conditionPhotoRoutes = Router({ mergeParams: true });

function fail(res: Response, status: number, message: string) {
  res.status(status).json({ success: false, message });
}

function comparisonConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.DAMAGE_GEMINI_MODEL?.trim();
  if (apiKey && model && process.env.DAMAGE_COMPARISON_ENABLED === "true") return { apiKey, model };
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
      select: { id: true, status_booking: true, vehicle: { select: { host_id: true } } },
    });
    if (!booking) return fail(res, 404, "Pemesanan tidak ditemukan.");
    res.locals.conditionBookingId = booking.id;
    res.locals.conditionBookingStatus = booking.status_booking;
    res.locals.conditionBookingHost = booking.vehicle.host_id === session.user.id;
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
    const comparisonAvailable = res.locals.conditionBookingHost &&
      res.locals.conditionBookingStatus === "COMPLETED" && Boolean(comparisonConfig());
    res.json({ success: true, photos, comparisonAvailable });
  } catch (error) {
    next(error);
  }
});

conditionPhotoRoutes.post("/compare/:angle", async (req, res, next) => {
  if (!res.locals.conditionBookingHost) return fail(res, 403, "Perbandingan foto hanya tersedia untuk Host pemesanan ini.");
  if (res.locals.conditionBookingStatus !== "COMPLETED") return fail(res, 409, "Selesaikan pengembalian sebelum membandingkan foto.");
  if (!req.is("application/json")) return fail(res, 415, "Gunakan format JSON untuk permintaan ini.");
  const angle = angleSchema.safeParse(req.params.angle);
  if (!angle.success) return fail(res, 400, "Sudut foto tidak valid.");
  const config = comparisonConfig();
  if (!config) return fail(res, 503, "Perbandingan foto belum tersedia.");

  const { user } = res.locals.session as AuthSession;
  if (activeComparisons.has(user.id)) return fail(res, 429, "Tunggu perbandingan sebelumnya selesai.");
  activeComparisons.add(user.id);
  const connection = new AbortController();
  const disconnect = () => connection.abort();
  res.once("close", disconnect);

  try {
    const photos = await prisma.conditionReport.findMany({
      where: { booking_id: res.locals.conditionBookingId, angle: angle.data, tipe_laporan: { in: phaseSchema.options } },
      select: { tipe_laporan: true, content_type: true, photo: true },
    });
    const readPhoto = (phase: z.infer<typeof phaseSchema>) => {
      const report = photos.find((photo) => photo.tipe_laporan === phase);
      if (report?.photo?.byteLength && report.content_type && allowedContentTypes.has(report.content_type)) {
        return { mimeType: report.content_type, data: Buffer.from(report.photo) };
      }
    };
    if (connection.signal.aborted) return;
    const checkIn = readPhoto("CHECK_IN");
    const checkOut = readPhoto("CHECK_OUT");
    if (!checkIn || !checkOut) return fail(res, 409, "Foto serah terima dan pengembalian untuk sudut ini harus lengkap.");

    const timeout = AbortSignal.timeout(45_000);
    try {
      const comparePhotos = createGeminiPhotoComparer(config.apiKey, config.model);
      const text = await comparePhotos({
        prompt: damageComparisonPrompt, angle: angle.data, checkIn, checkOut,
        signal: AbortSignal.any([connection.signal, timeout]),
      });
      const result = damageComparisonSchema.safeParse(JSON.parse(text));
      if (!result.success || result.data.angle !== angle.data) {
        return fail(res, 502, "Hasil perbandingan tidak valid. Coba lagi.");
      }
      res.json({ success: true, comparison: result.data });
    } catch {
      if (connection.signal.aborted) return;
      if (timeout.aborted) return fail(res, 504, "Perbandingan terlalu lama. Coba lagi.");
      fail(res, 502, "Perbandingan foto belum berhasil. Coba lagi.");
    }
  } catch (error) {
    if (!connection.signal.aborted) next(error);
  } finally {
    res.off("close", disconnect);
    activeComparisons.delete(user.id);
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
