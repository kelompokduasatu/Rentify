# Chatbot Asisten Sewa Rentify

Folder ini berisi desain fitur chatbot Rentify: asisten yang menjawab pertanyaan syarat dan proses sewa, serta merekomendasikan kendaraan dari data Rentify. Desain lengkapnya ada di [design-chatbot.md](design-chatbot.md). Halaman ini memberi konteksnya: asal kebutuhan, kaitan dengan modul lain, status, dan cara membaca desain.

## Status

| Hal | Keterangan |
| --- | --- |
| Tahap | Desain; kode belum dibuat |
| Target pertama | Demo Kamis, 3 Desember 2026, dengan milestone M1–M4 |
| Sesudah demo | M5 (rekomendasi lanjutan) dan M6 (evaluasi dan ketahanan) |
| Diperbarui | 1 Desember 2026 |

## Asal kebutuhan

Fitur ini menjawab functional requirement *Use Rental Chatbot* di worksheet Week 2:

> Sistem harus dapat menyediakan chatbot yang memberikan rekomendasi kendaraan dan menjawab pertanyaan terkait syarat maupun proses sewa.

Di use case diagram, chatbot ini dipakai Guest dan terhubung ke aktor AI System (Vision & NLP). Breakdown proyek di worksheet yang sama (Lab 2.5) memecahnya menjadi tiga pekerjaan, dan masing-masing terjawab di desain:

| Pekerjaan di breakdown | Dijawab di desain |
| --- | --- |
| Menentukan skenario percakapan (FAQ, rekomendasi kendaraan) | [Data seed dan skenario demo](design-chatbot.md#data-seed-dan-skenario-demo) dan [System prompt](design-chatbot.md#system-prompt) |
| Mengimplementasikan chatbot (rule-based atau berbasis LLM) | Berbasis LLM dengan tool dan RAG: [Keputusan utama](design-chatbot.md#keputusan-utama) dan [Arsitektur](design-chatbot.md#arsitektur) |
| Menguji respon chatbot terhadap berbagai pertanyaan | [Pengujian dan evaluasi](design-chatbot.md#pengujian-dan-evaluasi) |

## Kaitan dengan modul yang sudah ada

Chatbot tidak punya data kendaraan sendiri. Ia membaca dari modul yang sudah ada di repo dan tidak mengubah datanya.

| Modul di repo | Yang dipakai chatbot |
| --- | --- |
| Kendaraan (`vehicleRoutes.ts`, `vehicleQuery.ts`) | Parser dan filter pencarian (`parseVehicleListQuery`, `buildVehicleWhereClause`), detail kendaraan |
| Pemesanan (`bookingRoutes.ts`, `bookingHelpers.ts`) | Validasi tanggal dan aturan bentrok, untuk menyaring kendaraan yang masih kosong |
| Ulasan (`reviewRoutes.ts`) | Rating rata-rata untuk skor rekomendasi |
| Autentikasi (Auth.js) | Sesi opsional: pengguna login punya riwayat sendiri, pengunjung anonim tetap bisa bertanya |

Satu perubahan kecil di luar kode chatbot: `getVehicleRatingsMap` dipindah dari `vehicleRoutes.ts` ke `lib/` supaya bisa dipakai bersama.

Dokumen terkait di repo: [daftar fitur](../features.md) dan [dokumentasi API backend](../backend-api-testing.md).

## Cara membaca desain

| Peran | Mulai dari |
| --- | --- |
| Semua anggota | [Ringkasan](design-chatbot.md#ringkasan), [Keputusan utama](design-chatbot.md#keputusan-utama), [Arsitektur](design-chatbot.md#arsitektur) |
| Backend | [Tool dan rekomendasi](design-chatbot.md#tool-dan-rekomendasi), [RAG](design-chatbot.md#rag-pengetahuan-produk), [Model data](design-chatbot.md#model-data), [Kontrak API](design-chatbot.md#kontrak-api), [Struktur kode](design-chatbot.md#struktur-kode) |
| Frontend | [Kontrak API](design-chatbot.md#kontrak-api) (event SSE dan isi kartu), [Struktur kode](design-chatbot.md#struktur-kode) bagian frontend |
| Penguji | [Data seed dan skenario demo](design-chatbot.md#data-seed-dan-skenario-demo), [Pengujian dan evaluasi](design-chatbot.md#pengujian-dan-evaluasi) |
| Ketua tim | [Urutan pengerjaan dan jadwal](design-chatbot.md#urutan-pengerjaan-dan-jadwal), [Pertanyaan terbuka](design-chatbot.md#pertanyaan-terbuka-dan-sumber) |

## Breakdown per fitur

Pekerjaan dipecah menjadi 11 fitur, satu berkas per fitur, diurutkan menurut milestone. Setiap berkas berisi tujuan, tugas berbentuk checklist, berkas kode yang disentuh, ketergantungan, kriteria selesai, dan cara menguji. Kolom PIC di setiap berkas diisi tim saat pembagian tugas.

| # | Fitur | Milestone | Target |
| --- | --- | --- | --- |
| 01 | [Endpoint chat dan orchestrator](fitur/01-endpoint-chat.md) | M1 | Selasa malam–Rabu pagi |
| 02 | [Router LLM dan kuota](fitur/02-router-llm.md) | M1, M6 | Selasa malam; sisanya setelah demo |
| 03 | [Rekomendasi kendaraan](fitur/03-rekomendasi-kendaraan.md) | M1, M5 | Selasa malam–Rabu pagi; skor semantik setelah demo |
| 04 | [Sesi dan riwayat percakapan](fitur/04-sesi-dan-riwayat.md) | M2 | Rabu pagi |
| 05 | [Keamanan dan batas laju](fitur/05-keamanan.md) | M2 | Rabu pagi |
| 06 | [Jawaban FAQ dengan RAG](fitur/06-jawaban-faq-rag.md) | M3 | Rabu siang |
| 07 | [Widget chat](fitur/07-widget-chat.md) | M4 | Rabu sore |
| 08 | [Feedback jawaban](fitur/08-feedback.md) | M4 | Rabu sore |
| 09 | [Detail dan perbandingan kendaraan](fitur/09-detail-dan-perbandingan.md) | M5 | Setelah demo |
| 10 | [Evaluasi dengan golden set](fitur/10-evaluasi.md) | M6 | Setelah demo |
| 11 | [Handoff ke tim Rentify](fitur/11-handoff.md) | — | Menunggu halaman bantuan |

## Istilah

| Istilah | Arti di dokumen ini |
| --- | --- |
| Giliran | Satu pesan pengguna beserta seluruh proses sampai jawabannya terkirim |
| Tool (function calling) | Fungsi di server yang boleh diminta LLM, misalnya `cari_kendaraan`; LLM hanya meminta, server yang menjalankan |
| RAG | Retrieval-augmented generation: jawaban disusun dari potongan dokumen yang dicari lebih dulu, bukan dari ingatan model |
| Embedding | Deretan angka yang mewakili makna teks, dipakai untuk mencari teks yang mirip |
| pgvector | Ekstensi PostgreSQL untuk menyimpan dan mencari embedding |
| SSE | Server-Sent Events: server mengirim jawaban sedikit demi sedikit lewat satu koneksi HTTP |
| Circuit breaker | Penyedia LLM yang sedang gagal dilewati sementara, supaya tidak terus dicoba |
| Golden set | Kumpulan kasus uji beserta hasil yang diharapkan, dijalankan ulang setiap kali prompt atau model berubah |

## Keputusan yang masih terbuka

Dua hal perlu dijawab tim sebelum Rabu pagi, 2 Desember 2026:

- Apakah ekstensi `vector` bisa diaktifkan di database tim (Supabase) dan di image CI. Bila belum bisa, RAG memakai pencarian full-text dulu.
- Apakah basis pengetahuan chatbot menyebut terang-terangan bahwa pembayaran dan verifikasi wajah masih simulasi.

Daftar lengkapnya ada di [Pertanyaan terbuka dan sumber](design-chatbot.md#pertanyaan-terbuka-dan-sumber).

## Isi folder

```
docs/chatbot/
  README.md              # konteks dan panduan baca (halaman ini)
  design-chatbot.md      # desain lengkap
  fitur/                 # breakdown, satu berkas per fitur
    01-endpoint-chat.md
    02-router-llm.md
    03-rekomendasi-kendaraan.md
    04-sesi-dan-riwayat.md
    05-keamanan.md
    06-jawaban-faq-rag.md
    07-widget-chat.md
    08-feedback.md
    09-detail-dan-perbandingan.md
    10-evaluasi.md
    11-handoff.md
  img/
    arsitektur.svg
    urutan-pengerjaan.svg
```

Kode chatbot nanti berada di `backend/src/chat/`, `backend/knowledge/`, dan `components/ChatWidget.tsx` (rinciannya di [Struktur kode](design-chatbot.md#struktur-kode)).

Bila desain berubah, perbarui `design-chatbot.md`, diagram di `img/`, dan berkas fitur yang terdampak. README ini cukup diubah bila status, kaitan dengan modul lain, atau isi folder berubah.