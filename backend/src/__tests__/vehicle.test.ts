import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import express from "express";
import {
  formatDateOnlyUtc,
  MAX_PG_INT4,
  parseVehicleId,
  summarizeRatings,
} from "../lib/vehicleHelpers";
import {
  deleteVehiclePhotoIfOwned,
  extractSupabaseStoragePath,
  isSafeVehiclePhotoUrl,
  MAX_VEHICLE_PHOTO_BYTES,
  parseAndValidateImageBase64,
  saveVehiclePhoto,
  type VehiclePhotoStorage,
} from "../lib/vehicleMedia";
import {
  vehicleInputSchema,
  vehicleRoutes,
  vehicleUpdateSchema,
} from "../routes/vehicleRoutes";

describe("vehicleHelpers", () => {
  it("parseVehicleId mem-parsing ID valid dan menolak input tidak valid/overflow", () => {
    assert.equal(parseVehicleId("1"), 1);
    assert.equal(parseVehicleId("42"), 42);
    assert.equal(parseVehicleId(String(MAX_PG_INT4)), MAX_PG_INT4);
    assert.equal(parseVehicleId(["12", "34"]), 12);

    assert.equal(parseVehicleId(undefined), null);
    assert.equal(parseVehicleId(""), null);
    assert.equal(parseVehicleId("0"), null);
    assert.equal(parseVehicleId("-5"), null);
    assert.equal(parseVehicleId("abc"), null);
    assert.equal(parseVehicleId("12.5"), null);
    assert.equal(parseVehicleId(String(MAX_PG_INT4 + 1)), null);
  });

  it("summarizeRatings menghitung rata-rata 1 desimal dan jumlah ulasan", () => {
    assert.deepEqual(summarizeRatings([]), {
      averageRating: null,
      reviewCount: 0,
    });
    assert.deepEqual(summarizeRatings([5]), {
      averageRating: 5,
      reviewCount: 1,
    });
    assert.deepEqual(summarizeRatings([5, 4, 4]), {
      averageRating: 4.3,
      reviewCount: 3,
    });
  });

  it("formatDateOnlyUtc memformat Date menjadi YYYY-MM-DD", () => {
    const d = new Date("2026-11-28T15:30:00.000Z");
    assert.equal(formatDateOnlyUtc(d), "2026-11-28");
  });
});

describe("vehicleMedia", () => {
  it("isSafeVehiclePhotoUrl menerima path lokal aman dan http/https, menolak path traversal/protocol berbahaya", () => {
    assert.equal(isSafeVehiclePhotoUrl("/hrv.webp"), true);
    assert.equal(
      isSafeVehiclePhotoUrl("/uploads/vehicles/abc-123.jpg"),
      true
    );
    assert.equal(isSafeVehiclePhotoUrl("https://example.com/car.jpg"), true);
    assert.equal(isSafeVehiclePhotoUrl("http://localhost:4000/a.png"), true);

    assert.equal(isSafeVehiclePhotoUrl(""), false);
    assert.equal(isSafeVehiclePhotoUrl("//evil.com/x.png"), false);
    assert.equal(isSafeVehiclePhotoUrl("/../secret.png"), false);
    assert.equal(isSafeVehiclePhotoUrl("javascript:alert(1)"), false);
    assert.equal(isSafeVehiclePhotoUrl("data:image/png;base64,abc"), false);
  });

  it("parseAndValidateImageBase64 menerima PNG, JPEG, WebP valid dan menolak spoofed/oversized/MIME lain", () => {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const pngRes = parseAndValidateImageBase64(
      `data:image/png;base64,${pngBytes.toString("base64")}`
    );
    assert.equal(pngRes.ok, true);
    if (pngRes.ok) {
      assert.equal(pngRes.ext, "png");
      assert.equal(pngRes.mimeType, "image/png");
    }

    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const jpegRes = parseAndValidateImageBase64(
      `data:image/jpeg;base64,${jpegBytes.toString("base64")}`
    );
    assert.equal(jpegRes.ok, true);
    if (jpegRes.ok) {
      assert.equal(jpegRes.ext, "jpg");
      assert.equal(jpegRes.mimeType, "image/jpeg");
    }

    const webpBytes = Buffer.from("RIFF\x00\x00\x00\x00WEBP", "ascii");
    const webpRes = parseAndValidateImageBase64(
      `data:image/webp;base64,${webpBytes.toString("base64")}`
    );
    assert.equal(webpRes.ok, true);
    if (webpRes.ok) {
      assert.equal(webpRes.ext, "webp");
      assert.equal(webpRes.mimeType, "image/webp");
    }

    // Spoofed magic bytes (teks biasa diklaim sebagai PNG)
    const spoofed = parseAndValidateImageBase64(
      `data:image/png;base64,${Buffer.from("not-a-png").toString("base64")}`
    );
    assert.equal(spoofed.ok, false);

    // MIME tidak diizinkan (SVG)
    const svg = parseAndValidateImageBase64(
      `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`
    );
    assert.equal(svg.ok, false);

    // Ukuran > 5 MB
    const oversizedBuf = Buffer.alloc(MAX_VEHICLE_PHOTO_BYTES + 1, 0);
    oversizedBuf[0] = 0xff;
    oversizedBuf[1] = 0xd8;
    oversizedBuf[2] = 0xff;
    const oversized = parseAndValidateImageBase64(
      `data:image/jpeg;base64,${oversizedBuf.toString("base64")}`
    );
    assert.equal(oversized.ok, false);
  });

  it("extractSupabaseStoragePath mengekstrak path valid dan menolak origin/bucket berbeda atau traversal", () => {
    const supabaseUrl = "https://test-project.supabase.co";
    const bucket = "vehicle-photos";

    assert.equal(
      extractSupabaseStoragePath(
        "https://test-project.supabase.co/storage/v1/object/public/vehicle-photos/abc-123.png",
        supabaseUrl,
        bucket
      ),
      "abc-123.png"
    );
    assert.equal(
      extractSupabaseStoragePath(
        "https://other-project.supabase.co/storage/v1/object/public/vehicle-photos/abc-123.png",
        supabaseUrl,
        bucket
      ),
      null
    );
    assert.equal(
      extractSupabaseStoragePath(
        "https://test-project.supabase.co/storage/v1/object/public/other-bucket/abc-123.png",
        supabaseUrl,
        bucket
      ),
      null
    );
    assert.equal(
      extractSupabaseStoragePath(
        "https://test-project.supabase.co/storage/v1/object/public/vehicle-photos/../secret.png",
        supabaseUrl,
        bucket
      ),
      null
    );
    assert.equal(
      extractSupabaseStoragePath("/hrv.webp", supabaseUrl, bucket),
      null
    );
  });

  it("saveVehiclePhoto mengunggah ke storage dan deleteVehiclePhotoIfOwned menghapusnya dengan aman", async () => {
    const stored = new Map<string, { buffer: Buffer; contentType: string }>();
    const supabaseUrl = "https://test-project.supabase.co";
    const bucket = "vehicle-photos";

    const mockStorage: VehiclePhotoStorage = {
      supabaseUrl,
      bucket,
      async upload(objectPath, buffer, contentType) {
        stored.set(objectPath, { buffer, contentType });
        return {
          publicUrl: `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`,
        };
      },
      async remove(objectPath) {
        stored.delete(objectPath);
      },
    };

    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02,
    ]);
    const saved = await saveVehiclePhoto(
      `data:image/png;base64,${pngBytes.toString("base64")}`,
      mockStorage
    );
    assert.equal(saved.ok, true);
    if (!saved.ok) return;

    assert.match(
      saved.foto_url,
      /^https:\/\/test-project\.supabase\.co\/storage\/v1\/object\/public\/vehicle-photos\/[a-f0-9-]+\.png$/i
    );
    const objectPath = extractSupabaseStoragePath(
      saved.foto_url,
      supabaseUrl,
      bucket
    );
    assert.ok(objectPath);
    const uploaded = stored.get(objectPath);
    assert.ok(uploaded);
    assert.equal(uploaded.contentType, "image/png");
    assert.deepEqual(uploaded.buffer, pngBytes);

    // Path non-bucket tidak boleh menghapus item yang ada atau melempar error
    await deleteVehiclePhotoIfOwned("/hrv.webp", mockStorage);
    await deleteVehiclePhotoIfOwned(
      "https://example.com/external-car.png",
      mockStorage
    );
    assert.equal(stored.has(objectPath), true);

    // Hapus file hasil upload
    await deleteVehiclePhotoIfOwned(saved.foto_url, mockStorage);
    assert.equal(stored.has(objectPath), false);
  });
});

describe("vehicle Zod schemas", () => {
  it("vehicleInputSchema memvalidasi input kendaraan dan menolak harga negatif/terlalu besar", () => {
    const valid = vehicleInputSchema.safeParse({
      merk_model: "Toyota Avanza 2023",
      kategori: "MOBIL",
      harga_per_hari: 350000,
      foto_url: "/hrv.webp",
      transmisi: "AUTOMATIC",
      kapasitas: 7,
      lokasi: "Yogyakarta",
      deskripsi: "Unit bersih",
    });
    assert.equal(valid.success, true);

    const tooExpensive = vehicleInputSchema.safeParse({
      merk_model: "Toyota Avanza 2023",
      kategori: "MOBIL",
      harga_per_hari: 200_000_000,
      foto_url: "/hrv.webp",
      transmisi: "AUTOMATIC",
      kapasitas: 7,
      lokasi: "Yogyakarta",
    });
    assert.equal(tooExpensive.success, false);

    const negativePrice = vehicleInputSchema.safeParse({
      merk_model: "Toyota Avanza 2023",
      kategori: "MOBIL",
      harga_per_hari: -1000,
      foto_url: "/hrv.webp",
      transmisi: "AUTOMATIC",
      kapasitas: 7,
      lokasi: "Yogyakarta",
    });
    assert.equal(negativePrice.success, false);
  });

  it("vehicleUpdateSchema menerima status_ketersediaan valid dan menolak status invalid", () => {
    const valid = vehicleUpdateSchema.safeParse({
      status_ketersediaan: "MAINTENANCE",
      harga_per_hari: 400000,
    });
    assert.equal(valid.success, true);

    const invalid = vehicleUpdateSchema.safeParse({
      status_ketersediaan: "DIHAPUS",
    });
    assert.equal(invalid.success, false);
  });
});

describe("vehicleRoutes HTTP guards", () => {
  let server: http.Server;
  let baseUrl = "";

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/vehicles", vehicleRoutes);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr !== "string") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("GET /api/vehicles/abc dan /9999999999999 mengembalikan 400", async () => {
    const r1 = await fetch(`${baseUrl}/api/vehicles/abc`);
    assert.equal(r1.status, 400);

    const r2 = await fetch(`${baseUrl}/api/vehicles/9999999999999`);
    assert.equal(r2.status, 400);
  });

  it("Endpoint protected mengembalikan 401 tanpa sesi login", async () => {
    const rMyFleet = await fetch(`${baseUrl}/api/vehicles/my-fleet`);
    assert.equal(rMyFleet.status, 401);

    const rUpload = await fetch(`${baseUrl}/api/vehicles/upload-photo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: "abc" }),
    });
    assert.equal(rUpload.status, 401);

    const rPatch = await fetch(`${baseUrl}/api/vehicles/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ harga_per_hari: 400000 }),
    });
    assert.equal(rPatch.status, 401);

    const rDelete = await fetch(`${baseUrl}/api/vehicles/1`, {
      method: "DELETE",
    });
    assert.equal(rDelete.status, 401);
  });
});
