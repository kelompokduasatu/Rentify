-- Align the initial Auth.js table names with Prisma mappings before expanding vehicles.
-- Preserve existing records. Stop if both legacy and mapped tables exist.
BEGIN;

DO $$
DECLARE
    old_name text;
    new_name text;
BEGIN
    FOR old_name, new_name IN SELECT * FROM (VALUES
        ('User', 'users'),
        ('Account', 'accounts'),
        ('Session', 'sessions'),
        ('VerificationToken', 'verification_tokens')
    ) AS names(old_name, new_name)
    LOOP
        IF to_regclass(format('%I', old_name)) IS NOT NULL THEN
            IF to_regclass(format('%I', new_name)) IS NOT NULL THEN
                RAISE EXCEPTION 'Both % and % exist; reconcile the auth tables before migrating', old_name, new_name;
            END IF;
            EXECUTE format('ALTER TABLE %I RENAME TO %I', old_name, new_name);
        END IF;
    END LOOP;
END $$;

-- Keep constraint and index names aligned with Prisma without rebuilding tables.
DO $$
DECLARE
    item record;
BEGIN
    FOR item IN SELECT * FROM (VALUES
        (NULL::text, 'User_email_key', 'users_email_key'),
        ('users', 'User_pkey', 'users_pkey'),
        (NULL::text, 'Account_provider_providerAccountId_key', 'accounts_provider_providerAccountId_key'),
        ('accounts', 'Account_pkey', 'accounts_pkey'),
        ('accounts', 'Account_userId_fkey', 'accounts_userId_fkey'),
        (NULL::text, 'Session_sessionToken_key', 'sessions_sessionToken_key'),
        ('sessions', 'Session_pkey', 'sessions_pkey'),
        ('sessions', 'Session_userId_fkey', 'sessions_userId_fkey'),
        (NULL::text, 'VerificationToken_token_key', 'verification_tokens_token_key'),
        (NULL::text, 'VerificationToken_identifier_token_key', 'verification_tokens_identifier_token_key')
    ) AS names(table_name, old_name, new_name)
    LOOP
        IF item.table_name IS NULL THEN
            IF to_regclass(format('%I', item.old_name)) IS NOT NULL
                AND to_regclass(format('%I', item.new_name)) IS NULL THEN
                EXECUTE format('ALTER INDEX %I RENAME TO %I', item.old_name, item.new_name);
            END IF;
        ELSIF EXISTS (
            SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass(format('%I', item.table_name))
                AND conname = item.old_name
        ) THEN
            EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I', item.table_name, item.old_name, item.new_name);
        END IF;
    END LOOP;
END $$;

-- Bootstrap the rental tables on databases that only contain the auth migration.
DO $$ BEGIN CREATE TYPE "VehicleCategory" AS ENUM ('MOBIL', 'MOTOR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "TransmissionType" AS ENUM ('AUTOMATIC', 'MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "vehicles" (
    "id" SERIAL NOT NULL,
    "host_id" TEXT NOT NULL,
    "merk_model" TEXT NOT NULL,
    "kategori" "VehicleCategory" NOT NULL DEFAULT 'MOBIL',
    "harga_per_hari" INTEGER NOT NULL,
    "foto_url" TEXT NOT NULL,
    "transmisi" "TransmissionType" NOT NULL DEFAULT 'AUTOMATIC',
    "kapasitas" INTEGER NOT NULL,
    "lokasi" TEXT NOT NULL,
    "deskripsi" TEXT,
    "status_ketersediaan" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vehicles_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "bookings" (
    "id" SERIAL NOT NULL,
    "guest_id" TEXT NOT NULL,
    "vehicle_id" INTEGER NOT NULL,
    "tanggal_mulai" DATE NOT NULL,
    "tanggal_selesai" DATE NOT NULL,
    "status_booking" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bookings_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "bookings_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "payments" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "jumlah_bayar" INTEGER NOT NULL,
    "status_pembayaran" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "condition_reports" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "tipe_laporan" TEXT NOT NULL,
    "foto_url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "condition_reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "condition_reports_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "reviews" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "testimoni" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "payments_booking_id_key" ON "payments"("booking_id");

COMMIT;
