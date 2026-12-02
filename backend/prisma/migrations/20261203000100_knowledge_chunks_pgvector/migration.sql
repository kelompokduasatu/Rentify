-- Chatbot asisten sewa: basis pengetahuan RAG dan embedding kendaraan
-- (docs/chatbot fitur 06 & 03/M5).
--
-- Butuh ekstensi pgvector. Di Supabase aktif lewat perintah di bawah (atau
-- Dashboard -> Database -> Extensions); di CI memakai image pgvector/pgvector.
-- Indeks HNSW/GIN sengaja belum dibuat: dengan ratusan potongan, scan biasa
-- sudah cepat. Kolom `tsv` diisi skrip ingest, bukan kolom GENERATED, supaya
-- tidak memicu drift migrasi Prisma.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "knowledge_chunks" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embeddingModel" TEXT NOT NULL,
    "embedding" vector(768),
    "tsv" tsvector,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_embeddings" (
    "vehicle_id" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embeddingModel" TEXT NOT NULL,
    "embedding" vector(768),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_embeddings_pkey" PRIMARY KEY ("vehicle_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_chunks_source_heading_chunkIndex_key" ON "knowledge_chunks"("source", "heading", "chunkIndex");

-- AddForeignKey
ALTER TABLE "vehicle_embeddings" ADD CONSTRAINT "vehicle_embeddings_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
