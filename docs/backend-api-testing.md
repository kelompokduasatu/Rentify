# Dokumentasi Backend API & Panduan Pengujian Rentify

Dokumen ini merangkum seluruh endpoint backend Rentify yang telah selesai diimplementasikan (Fitur 1 s.d. Fitur 6 pada `docs/features.md`) beserta panduan persiapan, akun dummy, contoh payload, dan skenario pengujian.

---

## 1. Informasi Dasar & Persiapan Server

- **Base URL Default:** `http://localhost:4000`
- **CORS Origin Default:** `http://localhost:3000` (dikonfigurasi lewat `CORS_ORIGIN` di `backend/.env`, mendukung `credentials: true`)
- **Batas Payload JSON / Form:** `8mb` (mengembalikan `413` jika melebihi batas, `400` jika JSON tidak valid)
- **Static Files (Foto Upload):** `GET /uploads/*` (menyajikan file lokal di `backend/uploads/`)

### Variabel Environment (`backend/.env`)

Mengacu pada `backend/.env.example`:

- `DATABASE_URL` — PostgreSQL pooled connection string (Supabase transaction pooler, port `6543`, `?pgbouncer=true`)
- `DIRECT_URL` — PostgreSQL direct connection string (port `5432`, untuk `prisma migrate`)
- `AUTH_SECRET` — Secret penandatangan JWT sesi Auth.js dan token liveness HMAC-SHA256
- `AUTH_URL` — Origin publik backend, misalnya `http://localhost:4000` (tanpa `/api/auth`)
- `AUTH_GOOGLE_ID` & `AUTH_GOOGLE_SECRET` — Kredensial Google OAuth (opsional untuk login Google)
- `CORS_ORIGIN` — Origin frontend yang diizinkan (default `http://localhost:3000`)
- `PORT` — Port server Express (default `4000`)

### Perintah Menjalankan Backend & Test

Jalankan dari folder `backend/`:

```powershell
# 1. Generate Prisma Client & jalankan seed data dummy
npm run prisma:generate
npm run seed

# 2. Jalankan server mode development
npm run dev

# 3. Typecheck & Build TypeScript ke dist/
npx tsc --noEmit
npm run build

# 4. Jalankan seluruh unit test & HTTP guard test (29 test, 12 suites)
node.exe --test --test-reporter=spec dist/__tests__/vehicle.test.js dist/__tests__/vehicleQuery.test.js dist/__tests__/bookingPayment.test.js dist/__tests__/userReview.test.js
```

Tes integrasi booking dan pembayaran memakai database PostgreSQL uji yang sudah dimigrasi. Set `RENTIFY_TEST_DATABASE_URL` ke database tersebut sebelum menjalankan `node --test dist/__tests__/bookingPayment.integration.test.js`. Jika variabel kosong, skenario dilewati. GitHub Actions menjalankannya setelah menerapkan migrasi. Skenario membuat akun dan kendaraan sementara, lalu menghapus data buatannya setelah selesai.

---

## 2. Data Seed Dummy (`backend/prisma/seed.ts`)

Seluruh akun dummy menggunakan password yang sama: **`password123`**.

| Email | Password | Role | Verification Status | Keterangan |
|---|---|---|---|---|
| `host@rentify.test` | `password123` | `HOST` | `VERIFIED` | Pemilik kendaraan seed |
| `guest@rentify.test` | `password123` | `GUEST` | `VERIFIED` | Penyewa untuk uji booking & review |
| `admin@rentify.test` | `password123` | `ADMIN` | `VERIFIED` | Akses penuh Host & Guest |
| `google-only@rentify.test` | *(tanpa password)* | `GUEST` | `UNVERIFIED` | Untuk uji penolakan login credentials |

Kendaraan awal yang dibuat oleh `seed.ts` (milik `host@rentify.test`):

1. **Honda HR-V 2023** — `MOBIL`, `AUTOMATIC`, `5` kursi, lokasi `Sleman`, tarif `Rp 450.000/hari`, foto `/hrv.webp`, status `AVAILABLE`.
2. **Toyota Yaris 2022** — `MOBIL`, `AUTOMATIC`, `5` kursi, lokasi `Yogyakarta`, tarif `Rp 350.000/hari`, foto `/yaris.webp`, status `AVAILABLE`.

---

## 3. Cara Login untuk Pengujian API (Cookie Auth.js)

Autentikasi menggunakan cookie sesi `@auth/express` (strategi `jwt`). Untuk menguji endpoint terproteksi lewat `curl`:

```bash
# 1. Ambil CSRF token & simpan cookie awal
CSRF=$(curl -s -c cookies.txt http://localhost:4000/api/auth/csrf | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.csrfToken);")

# 2. Login menggunakan credentials (simpan cookie sesi ke cookies.txt)
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:4000/api/auth/callback/credentials \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -H "X-Auth-Return-Redirect: 1" \
  --data-urlencode "csrfToken=$CSRF" \
  --data-urlencode "email=host@rentify.test" \
  --data-urlencode "password=password123" \
  --data-urlencode "json=true"

# 3. Verifikasi sesi aktif
curl -s -b cookies.txt http://localhost:4000/api/auth/me
```

> **Catatan:** Untuk menguji sebagai Guest, ulangi langkah di atas dengan `email=guest@rentify.test` dan simpan ke file cookie terpisah (misalnya `guest_cookies.txt`).

---

## 4. Referensi Endpoint API

### A. Health & Utility

| Method | Endpoint | Auth / Guard | Keterangan |
|---|---|---|---|
| `GET` | `/` | Publik | Info server dan daftar seluruh endpoint |
| `GET` | `/health` | Publik | Health check (`{ success: true, message: "Server sehat." }`) |
| `GET` | `/api/host/ping` | `HOST` atau `ADMIN` | Uji akses role Host |
| `GET` | `/api/guest/ping` | `GUEST` atau `ADMIN` | Uji akses role Guest |

---

### B. Autentikasi & Face Liveness Dummy (Fitur 1)

#### 1. `POST /api/auth/validate-register` (atau `POST /api/auth/register?dryRun=true`)
Pra-validasi kredensial dan cek ketersediaan email sebelum memicu webcam.
- **Auth:** Publik
- **Body JSON:**
  ```json
  {
    "name": "Budi Santoso",
    "email": "budi@rentify.test",
    "password": "password123",
    "role": "GUEST",
    "phone": "081234567890"
  }
  ```
  - `name`: string `2..100` karakter
  - `email`: email valid (otomatis lowercase)
  - `password`: string `8..72` karakter
  - `role`: `"HOST"` | `"GUEST"` (default `"GUEST"`)
  - `phone`: opsional, `8..20` karakter
- **Respons:** `200 OK` jika valid & tersedia; `400` jika input invalid; `409` jika email sudah terdaftar.

#### 2. `POST /api/auth/verify-liveness-dummy`
Menjalankan verifikasi face liveness placeholder (simulasi ~1 detik, selalu mengembalikan `VALID`) dan menerbitkan `livenessToken` (HMAC-SHA256, berlaku 10 menit).
- **Auth:** Publik
- **Body JSON (opsional):**
  ```json
  {
    "imageBase64": "data:image/jpeg;base64,...",
    "sessionData": {}
  }
  ```
- **Respons `200 OK`:** Mengembalikan `status: "VALID"`, `livenessToken`, `expiresAt`, dan detail `verification` (`provider: "DUMMY_PLACEHOLDER"`).

#### 3. `POST /api/auth/register`
Mendaftarkan akun baru dengan status `verificationStatus: "VERIFIED"` setelah lolos verifikasi liveness.
- **Auth:** Publik
- **Body JSON:** Sama seperti `/validate-register` ditambah `livenessToken` (wajib valid dan belum kedaluwarsa).
- **Respons:** `201 Created` (`user` tanpa `passwordHash`); `400` jika data/token tidak valid; `409` jika email sudah terdaftar.

#### 4. `GET /api/auth/me`
Mengembalikan informasi user yang sedang login dari sesi JWT.
- **Auth:** Memerlukan sesi aktif (`401` jika belum login).
- **Respons `200 OK`:** `{ success: true, user: { id, name, email, role, verificationStatus, image } }`.

#### 5. Endpoint Auth.js (`/api/auth/*`)
Disediakan oleh `@auth/express`: `GET /api/auth/csrf`, `GET /api/auth/signin`, `GET /api/auth/signin/google`, `POST /api/auth/callback/credentials`, `GET /api/auth/session`, `POST /api/auth/signout`.

---

### C. Kendaraan, Katalog, Search & Filter (Fitur 2, 3, 5)

#### 1. `GET /api/vehicles`
Mengambil katalog kendaraan publik dengan dukungan pencarian teks, multi-parameter filter, sorting, serta ringkasan rating dari ulasan Guest.
- **Auth:** Publik
- **Query Parameters (semua opsional):**

| Parameter | Alias | Tipe / Pilihan | Default | Keterangan |
|---|---|---|---|---|
| `search` | `q` | string (maks 100) | - | Pencarian *case-insensitive* pada `merk_model`, `lokasi`, `deskripsi` |
| `city` | `lokasi` | string (maks 100) | - | Filter substring *case-insensitive* pada `lokasi` |
| `kategori` | - | `MOBIL`, `MOTOR` (bisa koma/array) | - | Contoh: `MOBIL` atau `MOBIL,MOTOR` |
| `transmisi` | - | `AUTOMATIC`, `MANUAL` (bisa koma/array) | - | Contoh: `AUTOMATIC` |
| `minPrice` | - | integer `0..100000000` | - | Batas harga minimum per hari |
| `maxPrice` | - | integer `0..100000000` | - | Batas harga maksimum per hari (`minPrice <= maxPrice`) |
| `minCapacity` | `kapasitas` | integer `1..50` | - | Kapasitas penumpang minimal |
| `availableOnly` | - | `true`/`1` atau `false`/`0` | `true` | Hanya tampilkan status `AVAILABLE` |
| `sortBy` | - | `newest`, `price_asc`, `price_desc`, `rating_desc` | `newest` | Urutan hasil |

- **Contoh:** `GET /api/vehicles?search=avanza&city=yogyakarta&transmisi=AUTOMATIC&maxPrice=500000&sortBy=price_asc`
- **Respons:** `200 OK` (`{ success: true, total, filters, vehicles }`, tiap kendaraan memuat `host`, `averageRating`, `reviewCount`); `400` jika parameter query tidak valid.

#### 2. `GET /api/vehicles/:id`
Mengambil detail lengkap satu kendaraan untuk halaman `/vehicles/[id]`.
- **Auth:** Publik
- **Respons `200 OK`:**
  - Data kendaraan lengkap + `averageRating` + `reviewCount`
  - `host`: `{ id, name, image, verificationStatus, createdAt, totalVehicles, averageRating, reviewCount }` (tanpa `email`/`phone`)
  - `reviews`: daftar ulasan Guest untuk kendaraan ini
  - `bookedDates`: jadwal terpakai aktif/mendatang (`PENDING`, `CONFIRMED`, `ONGOING`) dalam format `{ tanggal_mulai: "YYYY-MM-DD", tanggal_selesai: "YYYY-MM-DD", status_booking }`
- **Error:** `400` jika ID bukan integer positif valid; `404` jika kendaraan tidak ditemukan.

#### 3. `GET /api/vehicles/my-fleet`
Mengambil seluruh kendaraan milik Host yang sedang login (termasuk `totalBookings`, `averageRating`, `reviewCount`).
- **Auth:** `requireVerifiedHost()` (`HOST` atau `ADMIN` dengan `verificationStatus === "VERIFIED"`).

#### 4. `POST /api/vehicles/upload-photo`
Mengunggah foto kendaraan dalam format base64 data URL (JPEG, PNG, atau WebP; maksimal `5 MB`; divalidasi dengan *magic bytes*).
- **Auth:** `requireVerifiedHost()`
- **Body JSON:**
  ```json
  {
    "imageBase64": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
  }
  ```
- **Respons `201 Created`:** `{ success: true, foto_url: "/uploads/vehicles/<uuid>.jpg", url, mimeType, sizeBytes }`.

#### 5. `POST /api/vehicles`
Menyimpan unit kendaraan baru milik Host dengan status awal `AVAILABLE`.
- **Auth:** `requireVerifiedHost()`
- **Body JSON:**
  ```json
  {
    "merk_model": "Toyota Avanza Veloz 2023",
    "kategori": "MOBIL",
    "harga_per_hari": 350000,
    "foto_url": "/hrv.webp",
    "transmisi": "AUTOMATIC",
    "kapasitas": 7,
    "lokasi": "Yogyakarta",
    "deskripsi": "Unit bersih, AC dingin, siap lepas kunci."
  }
  ```
  - `harga_per_hari`: integer `1..100000000`
  - `kapasitas`: integer `1..50`
  - `foto_url`: URL `http://`/`https://` atau path lokal aman diawali `/` (tanpa `..` dan bukan `//`)
- **Respons:** `201 Created`; `400` jika validasi gagal.

#### 6. `PATCH /api/vehicles/:id`
Memperbarui sebagian/seluruh field spesifikasi kendaraan atau mengubah `status_ketersediaan` (`AVAILABLE` | `UNAVAILABLE` | `MAINTENANCE`).
- **Auth:** `requireVerifiedHost()` + hanya pemilik kendaraan atau `ADMIN` (`403` jika bukan).
- **Respons:** `200 OK`; `400` jika body kosong/invalid; `404` jika tidak ditemukan.

#### 7. `DELETE /api/vehicles/:id`
Menghapus kendaraan milik Host (dan menghapus file foto lokal `/uploads/vehicles/...` bila ada).
- **Auth:** `requireVerifiedHost()` + hanya pemilik kendaraan atau `ADMIN` (`403` jika bukan).
- **Respons:** `200 OK` (`deletedId`); `409 Conflict` jika masih ada booking berstatus `PENDING`, `CONFIRMED`, atau `ONGOING`.

---

### D. Instant Booking & Simulasi Pembayaran (Fitur 4)

#### 1. `POST /api/bookings`
Membuat reservasi kendaraan dengan status awal `PENDING`. Sistem memeriksa tanggal valid, durasi `1..90` hari, larangan menyewa unit sendiri, dan mencegah *double-booking* secara transaksional.
- **Auth:** `requireAuth()`
- **Body JSON:**
  ```json
  {
    "vehicle_id": 1,
    "tanggal_mulai": "2026-12-10",
    "tanggal_selesai": "2026-12-13"
  }
  ```
- **Respons:**
  - `201 Created`: mengembalikan `booking` (lengkap dengan `durationDays` & `totalHarga`)
  - `400`: format tanggal bukan `YYYY-MM-DD`, tanggal tidak valid (mis. `2026-02-30`), tanggal di masa lalu, `tanggal_selesai <= tanggal_mulai`, atau durasi `> 90` hari
  - `403`: Host mencoba menyewa kendaraannya sendiri
  - `404`: kendaraan tidak ditemukan
  - `409`: kendaraan tidak `AVAILABLE` atau tanggal bentrok dengan booking `PENDING`/`CONFIRMED`/`ONGOING` lain

#### 2. `GET /api/bookings`
Mengambil daftar pemesanan milik pengguna yang sedang login.
- **Auth:** `requireAuth()`
- **Query Params:**
  - `role`: `"guest"` (default) | `"host"` | `"all"`
  - `status`: `"PENDING"` | `"CONFIRMED"` | `"ONGOING"` | `"COMPLETED"` | `"CANCELLED"` (opsional)
- **Respons `200 OK`:** `{ success: true, total, bookings }`.

#### 3. `GET /api/bookings/:id`
Mengambil detail satu booking beserta data `vehicle`, `guest`, `payment`, dan `reviews`.
- **Auth:** `requireAuth()` — hanya `guest` penyewa, `host` pemilik kendaraan, atau `ADMIN` (`403` jika pihak lain).

#### 4. `PATCH /api/bookings/:id/status`
Memperbarui status booking dengan aturan transisi:

| Target Status | Siapa yang Boleh | Syarat Status Awal | Error jika Melanggar |
|---|---|---|---|
| `CANCELLED` | Guest, Host, atau Admin | `PENDING` atau `CONFIRMED` | `403` / `409` |
| `ONGOING` | Host pemilik atau Admin | `CONFIRMED` | `403` / `409` |
| `COMPLETED` | Host pemilik atau Admin | `CONFIRMED` atau `ONGOING` | `403` / `409` |

- **Body JSON:** `{ "status_booking": "COMPLETED" }`

#### 5. `POST /api/payments/simulate`
Menjalankan simulasi pembayaran instan (nominal `jumlah_bayar` dihitung di server dari `durationDays * harga_per_hari`).
- **Auth:** `requireAuth()` — hanya `guest` pemesan atau `ADMIN`.
- **Body JSON:**
  ```json
  {
    "booking_id": 1,
    "metode_pembayaran": "VIRTUAL_ACCOUNT",
    "outcome": "PAID"
  }
  ```
  - `metode_pembayaran`: `"VIRTUAL_ACCOUNT"` (default) | `"E_WALLET"` | `"BANK_TRANSFER"`
  - `outcome`: `"PAID"` (default) | `"FAILED"`
- **Respons:**
  - `200 OK` (jika `outcome: "PAID"`): `Payment` berstatus `PAID` dan `Booking` otomatis berubah menjadi `CONFIRMED`.
  - `402 Payment Required` (jika `outcome: "FAILED"`): `Payment` tercatat `FAILED` dan `Booking` tetap `PENDING` (dapat dicoba bayar ulang).
  - `409 Conflict`: booking sudah `CONFIRMED`/`PAID`, status bukan `PENDING`, kendaraan tidak `AVAILABLE`, atau jadwal bentrok dengan booking lain yang baru saja terkonfirmasi.

---

### E. Profil Pribadi, Profil Publik & Review/Rating (Fitur 6)

#### 1. `GET /api/users/profile`
Mengambil dashboard profil pribadi pengguna yang sedang login.
- **Auth:** `requireAuth()`
- **Respons `200 OK`:**
  - `profile`: data user (tanpa `passwordHash`), `reputation` (`{ averageRating, reviewCount }`), dan `stats`
  - `bookingsAsGuest`: riwayat sewa sebagai penyewa (dengan `myReview` dan `canReview`)
  - `fleet`: daftar armada milik user (dengan `totalBookings`, `averageRating`, `reviewCount`)
  - `incomingBookings`: daftar pesanan masuk untuk kendaraan milik user (dengan `myReview` dan `canReview`)
  - `reviewsReceived` & `reviewsGiven`

#### 2. `PATCH /api/users/profile`
Memperbarui profil pengguna yang sedang login (`name`, `phone`, `image`).
- **Auth:** `requireAuth()`
- **Body JSON (minimal 1 field):**
  ```json
  {
    "name": "Host Terverifikasi",
    "phone": "081299998888",
    "image": "/hrv.webp"
  }
  ```

#### 3. `GET /api/users/:id/public` (dan alias `GET /api/users/:id`)
Mengambil profil publik Host atau Guest untuk halaman `/users/[id]`.
- **Auth:** Publik
- **Respons `200 OK`:**
  - `user`: data publik (`id`, `name`, `image`, `role`, `verificationStatus`, `createdAt`, `reputation`, `stats` — **tanpa** `email`, `phone`, atau `passwordHash`)
  - `vehicles`: daftar kendaraan `AVAILABLE` milik user beserta rating per unit
  - `rentalHistory`: `{ asGuest: [...], asHost: [...] }` (khusus transaksi `COMPLETED`)
  - `reviews`: daftar ulasan yang diterima oleh user tersebut

#### 4. `POST /api/reviews`
Menambahkan ulasan dan rating bintang untuk transaksi booking yang sudah `COMPLETED`.
- **Auth:** `requireAuth()` (hanya `guest` atau `host` yang terlibat pada booking tersebut; maksimal 1 ulasan per pihak per booking).
- **Body JSON:**
  ```json
  {
    "booking_id": 1,
    "rating": 5,
    "testimoni": "Unit sangat bersih, AC dingin, dan host responsif."
  }
  ```
  - `rating`: integer `1..5`
  - `testimoni`: string `5..1000` karakter
- **Respons:** `201 Created` (`review` dilengkapi `direction: "GUEST_TO_HOST" | "HOST_TO_GUEST"` dan `targetUserId`); `403` jika bukan pihak booking; `409` jika booking belum `COMPLETED` atau sudah pernah memberi ulasan.

#### 5. `GET /api/reviews`
Mengambil daftar ulasan publik beserta `summary` (`averageRating`, `reviewCount`).
- **Auth:** Publik
- **Query Params (opsional):**
  - `vehicle_id`: ulasan Guest untuk kendaraan tertentu
  - `user_id`: ulasan yang **diterima** oleh user tertentu (baik sebagai Host maupun Guest)
  - `reviewer_id`: ulasan yang **diberikan** oleh user tertentu

---

## 5. Checklist Skenario Pengujian Manual (End-to-End)

1. **Registrasi & Face Liveness (Fitur 1):**
   - Panggil `POST /api/auth/validate-register` dengan email baru -> `200`.
   - Panggil `POST /api/auth/verify-liveness-dummy` -> dapat `livenessToken`.
   - Panggil `POST /api/auth/register` dengan `livenessToken` -> `201` dan `verificationStatus: "VERIFIED"`.
2. **Armada Host (Fitur 2):**
   - Login sebagai `host@rentify.test`.
   - Panggil `POST /api/vehicles/upload-photo` -> dapat `foto_url`.
   - Panggil `POST /api/vehicles` memakai `foto_url` tersebut -> `201`.
   - Panggil `PATCH /api/vehicles/:id` untuk ubah harga atau `status_ketersediaan: "MAINTENANCE"`, lalu kembalikan ke `"AVAILABLE"`.
3. **Katalog, Detail & Filter (Fitur 3 & 5):**
   - Panggil `GET /api/vehicles?search=hr-v&transmisi=AUTOMATIC&maxPrice=500000` -> pastikan hanya unit yang cocok yang tampil.
   - Panggil `GET /api/vehicles/:id` -> cek `host`, `reviews`, dan `bookedDates`.
4. **Booking & Simulasi Pembayaran (Fitur 4):**
   - Login sebagai `guest@rentify.test`.
   - Panggil `POST /api/bookings` untuk tanggal masa depan -> `201` (`PENDING`).
   - Uji *double-booking* dengan memanggil `POST /api/bookings` lagi di tanggal yang tumpang tindih -> harus `409`.
   - Panggil `POST /api/payments/simulate` dengan `outcome: "FAILED"` -> `402`, status booking tetap `PENDING`.
   - Panggil `POST /api/payments/simulate` dengan `outcome: "PAID"` -> `200`, status booking menjadi `CONFIRMED`.
5. **Penyelesaian Sewa, Review & Profil (Fitur 6):**
   - Login kembali sebagai `host@rentify.test`, panggil `PATCH /api/bookings/:id/status` -> `"ONGOING"`, lalu `"COMPLETED"`.
   - Sebagai `guest@rentify.test`, panggil `POST /api/reviews` -> `201` (`GUEST_TO_HOST`).
   - Sebagai `host@rentify.test`, panggil `POST /api/reviews` -> `201` (`HOST_TO_GUEST`).
   - Cek `GET /api/users/profile` (privat) dan `GET /api/users/:hostId/public` (publik) untuk memastikan riwayat sewa, rating rata-rata, dan daftar ulasan tampil akurat.

---

## 6. Ringkasan Kode Status Error API

| Status | Arti Umum |
|---|---|
| `400` | Input body, parameter ID, atau query filter tidak valid (menyertakan `errors` per field bila dari Zod) |
| `401` | Belum login / cookie sesi tidak ditemukan atau kedaluwarsa |
| `402` | Simulasi pembayaran gagal (`outcome: "FAILED"`) |
| `403` | Peran tidak sesuai atau mencoba mengakses/mengubah resource milik pengguna lain |
| `404` | Resource (`Vehicle`, `Booking`, `User`) tidak ditemukan |
| `409` | Konflik state (email duplikat, jadwal booking bentrok, kendaraan masih punya booking aktif, status tidak mengizinkan transisi/review, atau ulasan duplikat) |
| `413` | Payload request melebihi batas `8 MB` |
| `500` | Kesalahan internal server / koneksi database |
