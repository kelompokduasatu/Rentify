import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import {
  getSupabaseAdminClient,
  getSupabaseStorageBucket,
  getSupabaseUrl,
} from "./supabase";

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

export interface VehiclePhotoStorage {
  upload(
    path: string,
    buffer: Buffer,
    contentType: string
  ): Promise<{ publicUrl: string }>;
  remove(path: string): Promise<void>;
  supabaseUrl: string;
  bucket: string;
}

/**
 * Mengembalikan implementasi storage default berbasis Supabase Storage.
 */
export function getDefaultSupabasePhotoStorage(): VehiclePhotoStorage {
  const supabase = getSupabaseAdminClient();
  const bucket = getSupabaseStorageBucket();
  const supabaseUrl = getSupabaseUrl();

  return {
    supabaseUrl,
    bucket,
    async upload(objectPath: string, buffer: Buffer, contentType: string) {
      const { error } = await supabase.storage
        .from(bucket)
        .upload(objectPath, buffer, {
          contentType,
          upsert: false,
        });

      if (error) {
        throw new Error(
          `Gagal mengunggah foto ke Supabase Storage: ${error.message}`
        );
      }

      const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
      return { publicUrl: data.publicUrl };
    },
    async remove(objectPath: string) {
      const { error } = await supabase.storage.from(bucket).remove([objectPath]);
      if (error) {
        console.error("[deleteVehiclePhotoIfOwned]", error);
      }
    },
  };
}

/**
 * Mengekstrak object path di bucket Supabase Storage dari URL publiknya.
 * Mengembalikan null bila URL tidak berasal dari origin/bucket Supabase yang sesuai
 * atau mengandung path traversal.
 */
export function extractSupabaseStoragePath(
  fotoUrl: string,
  supabaseUrl: string,
  bucket: string
): string | null {
  if (!fotoUrl || !supabaseUrl || !bucket) {
    return null;
  }

  try {
    const url = new URL(fotoUrl.trim());
    const base = new URL(supabaseUrl.trim());
    if (url.origin !== base.origin) {
      return null;
    }

    const prefix = `/storage/v1/object/public/${bucket}/`;
    if (!url.pathname.startsWith(prefix)) {
      return null;
    }

    const rawObjectPath = url.pathname.slice(prefix.length);
    const decodedPath = decodeURIComponent(rawObjectPath);
    if (
      !decodedPath ||
      decodedPath.includes("..") ||
      decodedPath.includes("\\")
    ) {
      return null;
    }

    return decodedPath;
  } catch {
    return null;
  }
}

/**
 * Menyimpan foto kendaraan tervalidasi ke Supabase Storage.
 */
export async function saveVehiclePhoto(
  dataUrl: string,
  storage?: VehiclePhotoStorage
): Promise<SaveVehiclePhotoResult> {
  const parsed = parseAndValidateImageBase64(dataUrl);
  if (!parsed.ok) {
    return parsed;
  }

  const filename = `${crypto.randomUUID()}.${parsed.ext}`;
  const targetStorage = storage ?? getDefaultSupabasePhotoStorage();
  const { publicUrl } = await targetStorage.upload(
    filename,
    parsed.buffer,
    parsed.mimeType
  );

  return {
    ok: true,
    foto_url: publicUrl,
    mimeType: parsed.mimeType,
    sizeBytes: parsed.sizeBytes,
  };
}

/**
 * Menghapus file foto kendaraan yang dimiliki oleh sistem (baik di Supabase Storage
 * maupun file legacy lokal `/uploads/vehicles/`) secara aman (best-effort).
 */
export async function deleteVehiclePhotoIfOwned(
  fotoUrl: string,
  storage?: VehiclePhotoStorage
): Promise<void> {
  if (/^\/uploads\/vehicles\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(fotoUrl)) {
    const filename = path.posix.basename(fotoUrl);
    const resolved = path.resolve(VEHICLE_UPLOADS_DIR, filename);

    if (!resolved.startsWith(VEHICLE_UPLOADS_DIR + path.sep)) {
      return;
    }

    try {
      await fs.unlink(resolved);
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
        console.error("[deleteVehiclePhotoIfOwned]", err);
      }
    }
    return;
  }

  const supabaseUrl = storage ? storage.supabaseUrl : getSupabaseUrl();
  const bucket = storage ? storage.bucket : getSupabaseStorageBucket();
  const objectPath = extractSupabaseStoragePath(fotoUrl, supabaseUrl, bucket);
  if (!objectPath) {
    return;
  }

  try {
    const targetStorage = storage ?? getDefaultSupabasePhotoStorage();
    await targetStorage.remove(objectPath);
  } catch (err) {
    console.error("[deleteVehiclePhotoIfOwned]", err);
  }
}

export const deleteLocalVehiclePhotoIfOwned = deleteVehiclePhotoIfOwned;
