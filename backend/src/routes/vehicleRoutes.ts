import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  formatDateOnlyUtc,
  getStartOfTodayUtc,
  parseVehicleId,
  summarizeRatings,
} from "../lib/vehicleHelpers";
import {
  deleteVehiclePhotoIfOwned,
  isSafeVehiclePhotoUrl,
  saveVehiclePhoto,
} from "../lib/vehicleMedia";
import {
  buildVehicleOrderBy,
  buildVehicleWhereClause,
  parseVehicleListQuery,
  sortEnrichedVehiclesByRating,
} from "../lib/vehicleQuery";
import { requireVerifiedHost } from "../middleware/requireRole";
import type { AuthSession } from "../types/auth";

export const vehicleRoutes = Router();

export const VEHICLE_AVAILABILITY_STATUSES = [
  "AVAILABLE",
  "UNAVAILABLE",
  "MAINTENANCE",
] as const;

export const ACTIVE_BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "ONGOING",
] as const;

export const vehicleInputSchema = z.object({
  merk_model: z
    .string({ required_error: "Merk & model kendaraan wajib diisi." })
    .trim()
    .min(2, "Merk & model minimal 2 karakter.")
    .max(120, "Merk & model maksimal 120 karakter."),
  kategori: z.enum(["MOBIL", "MOTOR"], {
    errorMap: () => ({ message: "Kategori harus MOBIL atau MOTOR." }),
  }),
  harga_per_hari: z.coerce
    .number({
      required_error: "Harga sewa per hari wajib diisi.",
      invalid_type_error: "Harga sewa per hari harus berupa angka.",
    })
    .int("Harga sewa per hari harus berupa bilangan bulat.")
    .positive("Harga sewa per hari harus lebih dari Rp 0.")
    .max(100_000_000, "Harga sewa per hari maksimal Rp 100.000.000."),
  foto_url: z
    .string({ required_error: "URL atau path foto kendaraan wajib diisi." })
    .trim()
    .min(1, "URL atau path foto kendaraan wajib diisi.")
    .refine(
      isSafeVehiclePhotoUrl,
      "Foto harus berupa URL gambar (http/https) atau path lokal publik yang aman (contoh: /hrv.webp)."
    ),
  transmisi: z.enum(["AUTOMATIC", "MANUAL"], {
    errorMap: () => ({ message: "Transmisi harus AUTOMATIC atau MANUAL." }),
  }),
  kapasitas: z.coerce
    .number({
      required_error: "Kapasitas penumpang wajib diisi.",
      invalid_type_error: "Kapasitas penumpang harus berupa angka.",
    })
    .int("Kapasitas penumpang harus berupa bilangan bulat.")
    .min(1, "Kapasitas minimal 1 penumpang.")
    .max(50, "Kapasitas maksimal 50 penumpang."),
  lokasi: z
    .string({ required_error: "Lokasi / kota wajib diisi." })
    .trim()
    .min(2, "Lokasi / kota minimal 2 karakter.")
    .max(100, "Lokasi / kota maksimal 100 karakter."),
  deskripsi: z
    .string()
    .trim()
    .max(2000, "Deskripsi maksimal 2000 karakter.")
    .optional()
    .nullable(),
});

export const vehicleUpdateSchema = vehicleInputSchema.partial().extend({
  status_ketersediaan: z
    .enum(VEHICLE_AVAILABILITY_STATUSES, {
      errorMap: () => ({
        message:
          "Status ketersediaan harus AVAILABLE, UNAVAILABLE, atau MAINTENANCE.",
      }),
    })
    .optional(),
});

export const uploadPhotoSchema = z.object({
  imageBase64: z
    .string({ required_error: "Data gambar wajib diisi." })
    .trim()
    .min(1, "Data gambar wajib diisi."),
});

/**
 * Mengambil ringkasan rating (averageRating & reviewCount) dari ulasan Guest
 * untuk sekumpulan ID kendaraan dalam satu query.
 */
async function getVehicleRatingsMap(vehicleIds: number[]) {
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
 * GET /api/vehicles
 * Mengambil daftar kendaraan untuk katalog publik dengan dukungan search,
 * multi-parameter filter, dan sorting, dilengkapi ringkasan rating.
 */
vehicleRoutes.get("/", async (req, res) => {
  const parsedQuery = parseVehicleListQuery(req.query as Record<string, unknown>);
  if (!parsedQuery.ok) {
    res.status(400).json({
      success: false,
      message: parsedQuery.message,
      errors: parsedQuery.errors,
    });
    return;
  }

  const filters = parsedQuery.data;

  try {
    const vehicles = await prisma.vehicle.findMany({
      where: buildVehicleWhereClause(filters),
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
      orderBy: buildVehicleOrderBy(filters.sortBy),
    });

    const ratingsMap = await getVehicleRatingsMap(vehicles.map((v) => v.id));

    const enrichedVehicles = vehicles.map((v) => {
      const { averageRating, reviewCount } = summarizeRatings(
        ratingsMap.get(v.id) ?? []
      );
      return {
        ...v,
        averageRating,
        reviewCount,
      };
    });

    const resultVehicles =
      filters.sortBy === "rating_desc"
        ? sortEnrichedVehiclesByRating(enrichedVehicles)
        : enrichedVehicles;

    res.status(200).json({
      success: true,
      total: resultVehicles.length,
      filters,
      vehicles: resultVehicles,
    });
  } catch (error) {
    console.error("[GET /api/vehicles]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil daftar kendaraan.",
    });
  }
});

/**
 * GET /api/vehicles/my-fleet
 * Mengambil seluruh kendaraan milik Host yang sedang login,
 * dilengkapi jumlah booking dan ringkasan rating.
 */
vehicleRoutes.get("/my-fleet", requireVerifiedHost(), async (_req, res) => {
  const session = res.locals.session as AuthSession;

  try {
    const vehicles = await prisma.vehicle.findMany({
      where: {
        host_id: session.user.id,
      },
      include: {
        _count: {
          select: {
            bookings: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const ratingsMap = await getVehicleRatingsMap(vehicles.map((v) => v.id));

    const enrichedVehicles = vehicles.map(({ _count, ...v }) => {
      const { averageRating, reviewCount } = summarizeRatings(
        ratingsMap.get(v.id) ?? []
      );
      return {
        ...v,
        totalBookings: _count.bookings,
        averageRating,
        reviewCount,
      };
    });

    res.status(200).json({
      success: true,
      vehicles: enrichedVehicles,
    });
  } catch (error) {
    console.error("[GET /api/vehicles/my-fleet]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil daftar armada Anda.",
    });
  }
});

/**
 * POST /api/vehicles/upload-photo
 * Mengunggah foto kendaraan (data URL base64 JPEG/PNG/WebP maks 5 MB)
 * oleh Host terverifikasi.
 */
vehicleRoutes.post(
  "/upload-photo",
  requireVerifiedHost(),
  async (req, res) => {
    const parsed = uploadPhotoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Payload foto kendaraan tidak valid.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const saved = await saveVehiclePhoto(parsed.data.imageBase64);
      if (!saved.ok) {
        res.status(400).json({
          success: false,
          message: saved.message,
        });
        return;
      }

      const hostHeader = req.get("host");
      const fullUrl = /^https?:\/\//i.test(saved.foto_url)
        ? saved.foto_url
        : hostHeader
          ? `${req.protocol}://${hostHeader}${saved.foto_url}`
          : saved.foto_url;

      res.status(201).json({
        success: true,
        message: "Foto kendaraan berhasil diunggah.",
        foto_url: saved.foto_url,
        url: fullUrl,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
      });
    } catch (error) {
      console.error("[POST /api/vehicles/upload-photo]", error);
      res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server saat menyimpan foto kendaraan.",
      });
    }
  }
);

/**
 * POST /api/vehicles
 * Menyimpan kendaraan baru yang diunggah oleh Host terverifikasi.
 */
vehicleRoutes.post("/", requireVerifiedHost(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const parsed = vehicleInputSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Data spesifikasi kendaraan tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const {
    merk_model,
    kategori,
    harga_per_hari,
    foto_url,
    transmisi,
    kapasitas,
    lokasi,
    deskripsi,
  } = parsed.data;

  try {
    const vehicle = await prisma.vehicle.create({
      data: {
        host_id: session.user.id,
        merk_model,
        kategori,
        harga_per_hari,
        foto_url,
        transmisi,
        kapasitas,
        lokasi,
        deskripsi: deskripsi && deskripsi.length > 0 ? deskripsi : null,
        status_ketersediaan: "AVAILABLE",
      },
      include: {
        host: {
          select: {
            id: true,
            name: true,
            email: true,
            verificationStatus: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Kendaraan berhasil diunggah dan siap disewakan.",
      vehicle,
    });
  } catch (error) {
    console.error("[POST /api/vehicles]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat menyimpan data kendaraan.",
    });
  }
});

/**
 * GET /api/vehicles/:id
 * Mengambil detail lengkap 1 kendaraan untuk halaman `/vehicles/[id]`,
 * termasuk profil reputasi Host, daftar ulasan Guest, dan jadwal terpakai.
 */
vehicleRoutes.get("/:id", async (req, res) => {
  const vehicleId = parseVehicleId(req.params.id);
  if (vehicleId === null) {
    res.status(400).json({
      success: false,
      message: "ID kendaraan tidak valid.",
    });
    return;
  }

  try {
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

    if (!vehicle) {
      res.status(404).json({
        success: false,
        message: "Kendaraan tidak ditemukan.",
      });
      return;
    }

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

    res.status(200).json({
      success: true,
      vehicle: {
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
      },
    });
  } catch (error) {
    console.error("[GET /api/vehicles/:id]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat mengambil detail kendaraan.",
    });
  }
});

/**
 * PATCH /api/vehicles/:id
 * Memperbarui spesifikasi atau status ketersediaan kendaraan oleh Host pemiliknya.
 */
vehicleRoutes.patch("/:id", requireVerifiedHost(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const vehicleId = parseVehicleId(req.params.id);

  if (vehicleId === null) {
    res.status(400).json({
      success: false,
      message: "ID kendaraan tidak valid.",
    });
    return;
  }

  const parsed = vehicleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Data pembaruan kendaraan tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const updateFields = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined)
  );

  if (Object.keys(updateFields).length === 0) {
    res.status(400).json({
      success: false,
      message: "Minimal satu field harus diisi untuk memperbarui kendaraan.",
    });
    return;
  }

  try {
    const existing = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { id: true, host_id: true, foto_url: true },
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Kendaraan tidak ditemukan.",
      });
      return;
    }

    if (existing.host_id !== session.user.id && session.user.role !== "ADMIN") {
      res.status(403).json({
        success: false,
        message:
          "Akses ditolak. Anda hanya dapat mengubah kendaraan milik Anda sendiri.",
      });
      return;
    }

    const dataToUpdate: Record<string, unknown> = { ...updateFields };
    if ("deskripsi" in updateFields) {
      const desc = parsed.data.deskripsi;
      dataToUpdate.deskripsi = desc && desc.length > 0 ? desc : null;
    }

    const updated = await prisma.vehicle.update({
      where: { id: vehicleId },
      data: dataToUpdate,
      include: {
        host: {
          select: {
            id: true,
            name: true,
            email: true,
            verificationStatus: true,
          },
        },
      },
    });

    if (
      "foto_url" in dataToUpdate &&
      typeof dataToUpdate.foto_url === "string" &&
      dataToUpdate.foto_url !== existing.foto_url
    ) {
      await deleteVehiclePhotoIfOwned(existing.foto_url);
    }

    res.status(200).json({
      success: true,
      message: "Data kendaraan berhasil diperbarui.",
      vehicle: updated,
    });
  } catch (error) {
    console.error("[PATCH /api/vehicles/:id]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat memperbarui kendaraan.",
    });
  }
});

/**
 * DELETE /api/vehicles/:id
 * Menghapus kendaraan milik Host jika tidak memiliki penyewaan aktif.
 */
vehicleRoutes.delete("/:id", requireVerifiedHost(), async (req, res) => {
  const session = res.locals.session as AuthSession;
  const vehicleId = parseVehicleId(req.params.id);

  if (vehicleId === null) {
    res.status(400).json({
      success: false,
      message: "ID kendaraan tidak valid.",
    });
    return;
  }

  try {
    const existing = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { id: true, host_id: true, foto_url: true },
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Kendaraan tidak ditemukan.",
      });
      return;
    }

    if (existing.host_id !== session.user.id && session.user.role !== "ADMIN") {
      res.status(403).json({
        success: false,
        message:
          "Akses ditolak. Anda hanya dapat menghapus kendaraan milik Anda sendiri.",
      });
      return;
    }

    const activeBookingsCount = await prisma.booking.count({
      where: {
        vehicle_id: vehicleId,
        status_booking: {
          in: [...ACTIVE_BOOKING_STATUSES],
        },
      },
    });

    if (activeBookingsCount > 0) {
      res.status(409).json({
        success: false,
        message:
          "Kendaraan tidak dapat dihapus karena masih memiliki penyewaan aktif.",
      });
      return;
    }

    await prisma.vehicle.delete({
      where: { id: vehicleId },
    });

    await deleteVehiclePhotoIfOwned(existing.foto_url);

    res.status(200).json({
      success: true,
      message: "Kendaraan berhasil dihapus.",
      deletedId: vehicleId,
    });
  } catch (error) {
    console.error("[DELETE /api/vehicles/:id]", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server saat menghapus kendaraan.",
    });
  }
});
