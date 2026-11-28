import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export const MAX_VEHICLE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const UPLOADS_ROOT_DIR = path.resolve(process.cwd(), "uploads");
export const VEHICLE_UPLOADS_DIR = path.join(UPLOADS_ROOT_DIR, "vehicles");

export type ValidImageExtension = "jpg" | "png" | "webp";

export type ImageValidationResult =
  | {
      ok: true;
      buffer: Buffer;
      ext: ValidImageExtension;
      mimeType: string;
      sizeBytes: number;
    }
  | {
      ok: false;
      message: string;
    };

export type SaveVehiclePhotoResult =
  | {
      ok: true;
      foto_url: string;
      mimeType: string;
      sizeBytes: number;
    }
  | {
      ok: false;
      message: string;
    };

/**
 * Memastikan URL atau path foto aman:
 * - Path lokal diawali `/` (bukan `//`) dan tidak mengandung `..`
 * - Atau URL HTTP/HTTPS yang valid
 */
export function isSafeVehiclePhotoUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("..");
  }

  return /^https?:\/\/.+/i.test(trimmed);
}

/**
 * Memvalidasi data URL base64 gambar (JPEG/PNG/WebP), ukuran <= 5 MB,
 * serta kesesuaian magic bytes header file terhadap tipe MIME yang dideklarasikan.
 */
export function parseAndValidateImageBase64(
  dataUrl: string
): ImageValidationResult {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );

  if (!match) {
    return {
      ok: false,
      message:
        "Format gambar harus berupa data URL base64 bertipe JPEG, PNG, atau WebP.",
    };
  }

  const declaredSubtype = match[1].toLowerCase();
  const cleanBase64 = match[2].replace(/\s+/g, "");

  if (!cleanBase64) {
    return {
      ok: false,
      message: "Data base64 gambar tidak boleh kosong.",
    };
  }

  const buffer = Buffer.from(cleanBase64, "base64");
  if (buffer.length === 0) {
    return {
      ok: false,
      message: "Data gambar kosong atau tidak dapat didekode.",
    };
  }

  if (buffer.length > MAX_VEHICLE_PHOTO_BYTES) {
    return {
      ok: false,
      message: "Ukuran foto kendaraan maksimal 5 MB.",
    };
  }

  if (declaredSubtype === "jpeg" || declaredSubtype === "jpg") {
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (!isJpeg) {
      return {
        ok: false,
        message: "Header file tidak sesuai dengan format JPEG.",
      };
    }
    return {
      ok: true,
      buffer,
      ext: "jpg",
      mimeType: "image/jpeg",
      sizeBytes: buffer.length,
    };
  }

  if (declaredSubtype === "png") {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    if (!isPng) {
      return {
        ok: false,
        message: "Header file tidak sesuai dengan format PNG.",
      };
    }
    return {
      ok: true,
      buffer,
      ext: "png",
      mimeType: "image/png",
      sizeBytes: buffer.length,
    };
  }

  // WebP: RIFF....WEBP
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";
  if (!isWebp) {
    return {
      ok: false,
      message: "Header file tidak sesuai dengan format WebP.",
    };
  }

  return {
    ok: true,
    buffer,
    ext: "webp",
    mimeType: "image/webp",
    sizeBytes: buffer.length,
  };
}

/**
 * Menyimpan foto kendaraan tervalidasi ke direktori lokal `uploads/vehicles/`.
 */
export async function saveVehiclePhoto(
  dataUrl: string
): Promise<SaveVehiclePhotoResult> {
  const parsed = parseAndValidateImageBase64(dataUrl);
  if (!parsed.ok) {
    return parsed;
  }

  await fs.mkdir(VEHICLE_UPLOADS_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}.${parsed.ext}`;
  const targetPath = path.join(VEHICLE_UPLOADS_DIR, filename);

  await fs.writeFile(targetPath, parsed.buffer);

  return {
    ok: true,
    foto_url: `/uploads/vehicles/${filename}`,
    mimeType: parsed.mimeType,
    sizeBytes: parsed.sizeBytes,
  };
}

/**
 * Menghapus file foto lokal yang sebelumnya diunggah ke `/uploads/vehicles/`
 * secara aman (best-effort, tidak menyentuh path lain seperti `/hrv.webp`).
 */
export async function deleteLocalVehiclePhotoIfOwned(
  fotoUrl: string
): Promise<void> {
  if (!/^\/uploads\/vehicles\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(fotoUrl)) {
    return;
  }

  const filename = path.posix.basename(fotoUrl);
  const resolved = path.resolve(VEHICLE_UPLOADS_DIR, filename);

  if (!resolved.startsWith(VEHICLE_UPLOADS_DIR + path.sep)) {
    return;
  }

  try {
    await fs.unlink(resolved);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
      console.error("[deleteLocalVehiclePhotoIfOwned]", err);
    }
  }
}
