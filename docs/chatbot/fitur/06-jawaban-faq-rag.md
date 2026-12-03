# Fitur 06: Jawaban FAQ dengan RAG

_Milestone: M3 · Target: Rabu siang · PIC: belum ditentukan · Desain: [RAG pengetahuan produk](../design-chatbot.md#rag-pengetahuan-produk), [Model data](../design-chatbot.md#model-data)_

## Tujuan

Menjawab pertanyaan syarat, proses, dan kebijakan sewa hanya dari berkas yang di-review tim, dan mengaku belum tahu bila jawabannya tidak ada.

## Tugas

- [ ] Pastikan ekstensi `vector` bisa diaktifkan di database tim (Supabase), dan ganti image CI dari `postgres:18` ke image `pgvector/pgvector` dengan versi PostgreSQL yang sama. Bila belum bisa, pakai jalur cadangan di bawah.
- [ ] Tambahkan model `KnowledgeChunk` ke `schema.prisma`; buat migrasi dengan `--create-only`, lalu tambahkan `CREATE EXTENSION IF NOT EXISTS vector;` di baris pertama.
- [ ] Tulis enam berkas di `backend/knowledge/` (`akun.md`, `sewa.md`, `pembayaran.md`, `pembatalan.md`, `ulasan.md`, `host.md`) dari tabel isi awal di desain, lalu minta review tim.
- [ ] Buat `rag/embed.ts` untuk `gemini-embedding-2` (768 dimensi).
- [ ] Buat `rag/ingest.ts` dan script `npm run ingest`: potong per heading `##` (300–500 token, overlap ±50), hitung hash, embed ulang hanya potongan yang berubah, isi kolom `tsv` dengan `$executeRaw`.
- [ ] Buat `rag/retrieve.ts`: 10 teratas cosine + 10 teratas full-text `indonesian`, gabung dengan RRF (k = 60), ambil 4; kembalikan kosong bila di bawah ambang.
- [ ] Buat `tools/searchKnowledge.ts` dan daftarkan ke orchestrator.
- [ ] Cache FAQ dengan kunci pertanyaan ternormalisasi + versi basis pengetahuan. Pakai cache hanya untuk pesan pertama sebuah sesi, supaya pertanyaan lanjutan yang bergantung pada konteks tidak mendapat jawaban dari percakapan lain.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/knowledge/*.md` | Baru, enam berkas |
| `backend/src/chat/rag/embed.ts` | Baru |
| `backend/src/chat/rag/ingest.ts` | Baru |
| `backend/src/chat/rag/retrieve.ts` | Baru |
| `backend/src/chat/tools/searchKnowledge.ts` | Baru |
| `backend/prisma/schema.prisma` | Diubah: `KnowledgeChunk` |
| `backend/package.json` | Diubah: script `ingest` |
| `.github/workflows/main.yml` | Diubah: image PostgreSQL dengan pgvector |

## Bergantung pada

- [01 Endpoint chat dan orchestrator](01-endpoint-chat.md).
- Keputusan tim: ekstensi `vector` di Supabase, dan apakah basis pengetahuan menyebut bahwa pembayaran dan verifikasi wajah masih simulasi.

## Selesai bila

- [ ] Skenario demo 1 dijawab dari potongan `pembatalan.md`.
- [ ] Skenario demo 6 (denda lecet) dijawab "belum punya informasinya", tanpa angka.
- [ ] `npm run ingest` kedua tanpa perubahan berkas tidak memanggil API embedding.
- [ ] `prisma migrate deploy` di CI lolos dengan ekstensi `vector`.

## Cara menguji

Jalankan `npm run ingest`, cek jumlah baris di `knowledge_chunks`, lalu jalankan skenario demo 1 dan 6.

Jalur cadangan: bila ekstensi `vector` belum bisa aktif, buat `KnowledgeChunk` tanpa kolom `embedding`, retrieval memakai full-text saja, dan kolom `embedding` ditambahkan di migrasi berikutnya.