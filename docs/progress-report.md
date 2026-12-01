# Laporan Evaluasi Progress Proyek — Rentify

**Tanggal Evaluasi:** 1 Desember 2026  
**Referensi Scope:** [docs/index.md](./index.md) & [docs/features.md](./features.md)

---

## 1. Ringkasan Eksekutif

Secara keseluruhan, pengembangan **Milestone 1 (6 Fitur Utama)** pada proyek **Rentify: Smart P2P Vehicle Sharing** telah mencapai **~90% selesai**:

- **Backend (Express + Prisma + Auth.js):** Seluruh skema database, migrasi, endpoint API, dan unit test untuk ke-6 fitur utama Milestone 1 sudah tersedia dan terstruktur dengan baik.
- **Frontend (Next.js App Router):** Fitur 1 hingga Fitur 5 sudah memiliki halaman dan komponen antarmuka lengkap. Pada **Fitur 6**, komponen review (`BookingReview.tsx`) dan halaman profil pribadi (`/profile`) sudah ada, namun **halaman profil publik (`/users/[id]`) belum dibuat** dan perlu diselesaikan untuk menutup seluruh scope Milestone 1.
- **Milestone Lanjutan:** 4 fitur lanjutan (e-KYC dokumen KTP/SIM, Deteksi Kerusakan Kendaraan, Chatbot AI, dan Pelacakan GPS) belum dimulai dan memang dijadwalkan untuk fase berikutnya.

---

## 2. Evaluasi Progress per Fitur (Milestone 1)

| No | Fitur (Sesuai `docs/features.md` & `docs/index.md`) | Status | Backend | Frontend | Keterangan / Gap |
|---|---|---|---|---|---|
| **1** | **Verifikasi Face Liveness pada Registrasi** | ✅ Selesai (Placeholder) | `authRoutes.ts`, `lib/liveness.ts` | `app/register/page.tsx`, `components/RegisterCard.tsx` | Menggunakan fungsi dummy placeholder yang mengembalikan status `VALID`; siap ditukar dengan Azure Face Liveness API. |
| **2** | **Listing Kendaraan oleh Host** | ✅ Selesai | `vehicleRoutes.ts`, `middleware/requireRole.ts` | `app/host/vehicles/page.tsx`, `new/page.tsx`, `[id]/edit/page.tsx`, `app/host/dashboard/` | Host dapat menambah, mengedit, dan mengelola armada serta melihat pesanan masuk (`HostBookings.tsx`). |
| **3** | **Display Katalog & Dynamic Detail Page** | ✅ Selesai | `vehicleRoutes.ts` (`GET /api/vehicles`, `/:id`) | `app/home/page.tsx`, `app/vehicles/page.tsx`, `app/vehicles/[id]/page.tsx` | Katalog publik dan halaman detail dinamis per kendaraan sudah tersedia. |
| **4** | **Instant Booking & Simulasi Pembayaran** | ✅ Selesai | `bookingRoutes.ts`, `paymentRoutes.ts`, `lib/bookingHelpers.ts` | `components/VehicleBookingForm.tsx`, `app/bookings/`, `components/BookingCheckout.tsx` | Pemesanan instan dengan pengecekan tanggal dan simulasi pembayaran mock sudah terimplementasi. |
| **5** | **Sistem Pencarian & Multi-Parameter Filter** | ✅ Selesai | `lib/vehicleQuery.ts` | `app/home/page.tsx`, `app/vehicles/page.tsx`, `lib/vehicle-catalog.ts` | Mendukung pencarian teks serta filter kategori, transmisi, harga, dan ketersediaan. |
| **6** | **Profil Pribadi, Profil Publik & Rating/Review** | 🟡 Sebagian (Backend Lengkap, Frontend Belum Lengkap) | `userRoutes.ts` (`/profile`, `/:id/public`), `reviewRoutes.ts` | `app/profile/page.tsx`, `components/BookingReview.tsx` | Backend API sudah lengkap. **Gap Frontend:** halaman profil publik `app/users/[id]/page.tsx` belum dibuat, dan integrasi tab lengkap di `/profile` perlu diverifikasi. |

---

## 3. Status Milestone Lanjutan (Belum Dimulai)

Sesuai tabel *Rancangan Fitur Solusi* di [docs/index.md](./index.md), fitur-fitur berikut berada di luar Milestone 1 dan belum diimplementasikan:

1. **e-KYC & Verifikasi Dokumen Lanjutan** — Validasi otomatis KTP, SIM, dan pencocokan biometrik penyewa.
2. **Integrasi Azure Face Liveness API** — Mengganti placeholder dummy pada `backend/src/lib/liveness.ts` dengan Microsoft Azure Face Liveness API.
3. **Deteksi Kerusakan Kendaraan** — Analisis foto kondisi fisik kendaraan sebelum (*check-in*) dan sesudah (*check-out*) masa sewa.
4. **Chatbot Asisten Sewa** — Rekomendasi kendaraan dan bantuan syarat sewa berbasis AI.
5. **Pelacakan GPS** — Pelacakan lokasi *real-time* kendaraan yang sedang disewakan.

---

## 4. Rencana Tindak Lanjut (Next Steps)

### Prioritas 1 — Menuntaskan Milestone 1
1. **Buat Halaman Profil Publik (`app/users/[id]/page.tsx`):**
   - Konsumsi endpoint `GET /api/users/:id/public` yang sudah tersedia di `backend/src/routes/userRoutes.ts`.
   - Tampilkan nama, foto profil, peran (`HOST`/`GUEST`), badge `VERIFIED`, skor rating rata-rata, daftar ulasan/testimoni, serta etalase kendaraan aktif jika user adalah `HOST`.
   - Tambahkan tautan menuju `/users/[id]` dari halaman detail kendaraan (`/vehicles/[id]`) pada bagian profil Host.
2. **Verifikasi & Lengkapi Halaman Profil Pribadi (`app/profile/page.tsx`):**
   - Pastikan tab **Riwayat Sewa (Guest)** dan **Armada Saya (Host)** terhubung penuh ke `GET /api/users/profile` serta mendukung edit profil (`PATCH /api/users/profile`) dan pemberian ulasan (`POST /api/reviews`).
3. **Pengujian End-to-End & Build Check:**
   - Tambahkan skrip `test` di `backend/package.json` untuk menjalankan seluruh unit test di `backend/src/__tests__/`.
   - Jalankan `npm run build` dan `npm run lint` di frontend serta `npm --prefix backend run build` di backend untuk memastikan tidak ada error kompilasi.

### Prioritas 2 — Persiapan Milestone Lanjutan
1. Integrasi **Microsoft Azure Face Liveness API** menggantikan dummy placeholder di `backend/src/lib/liveness.ts`.
2. Perancangan skema dan modul untuk **e-KYC dokumen (KTP/SIM)**, **Deteksi Kerusakan Kendaraan**, **Chatbot Asisten Sewa**, dan **Pelacakan GPS**.
