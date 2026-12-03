ALTER TABLE "condition_reports"
    ADD COLUMN "angle" TEXT,
    ADD COLUMN "content_type" TEXT,
    ADD COLUMN "photo" BYTEA;

CREATE UNIQUE INDEX "condition_reports_booking_id_tipe_laporan_angle_key"
    ON "condition_reports"("booking_id", "tipe_laporan", "angle");
