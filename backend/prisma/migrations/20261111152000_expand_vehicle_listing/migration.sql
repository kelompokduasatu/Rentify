-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "VehicleCategory" AS ENUM ('MOBIL', 'MOTOR');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "TransmissionType" AS ENUM ('AUTOMATIC', 'MANUAL');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable: Perluasan atribut tabel vehicles untuk Fitur 2 (Listing & Fleet Management)
ALTER TABLE "vehicles"
  ADD COLUMN IF NOT EXISTS "kategori" "VehicleCategory" NOT NULL DEFAULT 'MOBIL',
  ADD COLUMN IF NOT EXISTS "foto_url" TEXT NOT NULL DEFAULT '/hrv.webp',
  ADD COLUMN IF NOT EXISTS "transmisi" "TransmissionType" NOT NULL DEFAULT 'AUTOMATIC',
  ADD COLUMN IF NOT EXISTS "kapasitas" INTEGER NOT NULL DEFAULT 4,
  ADD COLUMN IF NOT EXISTS "lokasi" TEXT NOT NULL DEFAULT 'Yogyakarta',
  ADD COLUMN IF NOT EXISTS "deskripsi" TEXT,
  ALTER COLUMN "status_ketersediaan" SET DEFAULT 'AVAILABLE';
