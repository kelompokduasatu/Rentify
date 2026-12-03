# Rentify

Easy P2P Ride Sharing: platform sewa kendaraan antar pengguna. Pemilik kendaraan yang sedang tidak dipakai (Host) bisa menyewakannya kepada pengguna lain yang membutuhkan (Guest).

Link deployment: [Rentify](https://rentify.rakanroom.my.id)

Halaman proyek dan laporan progres: [kelompokduasatu.github.io/Rentify](https://kelompokduasatu.github.io/Rentify/)

## Tim

Kelompokduasatu

| Peran | Nama | NIM |
| --- | --- | --- |
| Ketua Kelompok | Rian Prasetya Munaji | 24/545573/TK/60702 |
| Anggota | Rakan Hendian Ramadhan | 24/540158/TK/59909 |
| Anggota | Stella Florencia Doulim | 24/542739/TK/60285 |

## Fitur utama

- **Akun**: daftar sebagai Guest atau Host dengan verifikasi wajah lewat kamera, masuk dengan email atau akun Google.
- **Katalog kendaraan**: mobil dan motor, pencarian dan filter (kota, jenis, transmisi, harga, kapasitas), halaman detail dengan rating dan tanggal terpakai.
- **Pemesanan**: pilih tanggal sewa (1–90 hari, tanpa bentrok dengan pemesanan lain), lalu batalkan bila belum berjalan.
- **Pembayaran simulasi**: metode virtual account, e-wallet, atau transfer bank, dengan skenario berhasil atau gagal. **Tidak ada uang yang ditagihkan.**
- **Armada Host**: unggah dan ubah kendaraan, atur status ketersediaan, mulai dan selesaikan masa sewa.
- **Foto kondisi**: foto serah terima dan pengembalian, dengan perbandingan kerusakan berbantuan AI (opsional).
- **Ulasan dua arah**: Guest dan Host saling memberi rating 1–5 setelah sewa selesai, ditampilkan di profil publik.
- **Chatbot asisten sewa**: menjawab syarat dan proses sewa dari basis pengetahuan, dan merekomendasikan kendaraan dari data asli. Hanya tampil untuk pengguna yang sudah login.

Daftar fitur yang direncanakan ada di [docs/features.md](docs/features.md).

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Frontend | Next.js 16.3, React 19, Tailwind CSS 4, MediaPipe (verifikasi wajah) |
| Backend | Express, TypeScript, Auth.js, Zod |
| Database | PostgreSQL (Supabase) melalui Prisma 6, ekstensi pgvector |
| Penyimpanan foto | Supabase Storage |
| AI | Gemini (cadangan Groq) untuk chatbot; Gemini atau Ollama untuk perbandingan kerusakan |
| Infrastruktur | Docker Compose, GitHub Actions |

## Struktur folder

```
app/                  # halaman Next.js (App Router)
components/           # komponen UI, termasuk ChatWidget
lib/                  # klien API frontend
backend/
  src/routes/         # endpoint Express
  src/lib/            # logika bersama (booking, kendaraan, ulasan, foto kondisi)
  src/chat/           # chatbot: orchestrator, tool, RAG, router LLM
  prisma/             # skema, migrasi, seed
  knowledge/          # basis pengetahuan chatbot (Markdown)
  eval/               # golden set dan skrip evaluasi chatbot
docs/                 # dokumentasi proyek (GitHub Pages)
```

## Menjalankan secara lokal

Prasyarat: Node.js 22 dan database PostgreSQL dengan ekstensi `vector` (Supabase sudah menyediakannya).

### 1. Konfigurasi backend

```bash
cp backend/.env.example backend/.env
```

Isi `backend/.env`. Variabel yang wajib:

| Variabel | Isi |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | Connection string PostgreSQL. Di Supabase: Project Settings → Database |
| `AUTH_SECRET` | String acak, buat dengan `npx auth secret` |
| `AUTH_URL` | Alamat backend, mis. `http://localhost:4000` |
| `CORS_ORIGIN` | Alamat frontend, mis. `http://localhost:3000` |
| `GEMINI_API_KEY` dan/atau `GROQ_API_KEY` | API key LLM untuk chatbot |
| `LLM_MODEL_LIGHT`, `LLM_MODEL_REC` | Model Gemini untuk chatbot, disarankan `gemini-3.5-flash-lite` |

Opsional: `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` untuk login Google, `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` untuk unggah foto, dan `DAMAGE_COMPARISON_ENABLED=true` beserta `DAMAGE_GEMINI_MODEL` untuk perbandingan kerusakan. Penjelasan setiap variabel ada di [backend/.env.example](backend/.env.example).

### 2. Backend (port 4000)

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy   # buat tabel, termasuk ekstensi vector
npm run seed                # akun dan kendaraan demo
npm run ingest              # isi basis pengetahuan chatbot
npm run dev
```

### 3. Frontend (port 3000)

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Bila backend tidak berada di `http://localhost:4000`, jalankan frontend dengan `NEXT_PUBLIC_BACKEND_URL=<alamat-backend> npm run dev`.

## Menjalankan dengan Docker

```bash
NEXT_PUBLIC_BACKEND_URL=http://<alamat-server>:4000 docker compose up -d --build
```

Backend membaca `backend/.env`. Container tidak menjalankan migrasi, seed, atau ingest, jadi jalankan langkah itu dari folder `backend/` terhadap database yang sama sebelum container dipakai. Frontend dan backend sebaiknya diakses dari host yang sama supaya cookie sesi berjalan.

## Akun demo

Dibuat oleh `npm run seed`:

| Email | Peran | Kata sandi |
| --- | --- | --- |
| `host@rentify.test` | Host (terverifikasi) | `password123` |
| `guest@rentify.test` | Guest | `password123` |
| `admin@rentify.test` | Admin | `password123` |
| `google-only@rentify.test` | Guest tanpa kata sandi, untuk menguji akun yang hanya bisa login lewat Google | - |

Akun ini hanya untuk demo. Ganti kata sandinya sebelum database dipakai di luar demo.

## Skrip

| Perintah | Lokasi | Fungsi |
| --- | --- | --- |
| `npm run dev` | root, `backend/` | Server pengembangan |
| `npm run build` | root, `backend/` | Build produksi |
| `npm run lint` | root | ESLint untuk seluruh repo |
| `npm run seed` | `backend/` | Isi akun, kendaraan, dan pemesanan demo |
| `npm run ingest` | `backend/` | Muat `backend/knowledge/*.md` ke basis pengetahuan chatbot |
| `npm run embed:vehicles` | `backend/` | Buat embedding deskripsi kendaraan untuk skor rekomendasi |
| `npm run eval` | `backend/` | Evaluasi chatbot dengan golden set; butuh `EVAL_DATABASE_URL` terpisah dan memakai kuota LLM |
| `npm run build && node --test dist/__tests__/*.test.js` | `backend/` | Test backend (butuh `AUTH_SECRET`) |

## Chatbot asisten sewa

Chatbot memakai satu LLM dengan tool yang hanya membaca data: mencari kendaraan dan menampilkan kartu rekomendasi dari database, serta mencari jawaban kebijakan dari `backend/knowledge/*.md`. Kartu kendaraan selalu dibuat server dari database, bukan dari teks LLM. Jawaban dikirim lewat streaming (SSE) dan riwayat percakapan disimpan per sesi.

Setiap kali isi `backend/knowledge/*.md` berubah, jalankan `npm run ingest` di `backend/` supaya chatbot memakai versi terbaru.

Desain lengkap, keputusan, dan skenario demo ada di [docs/chatbot/](docs/chatbot/README.md).

## Dokumentasi

- [Halaman proyek dan jawaban modul](docs/index.md)
- [Laporan progres](docs/progress-report.md)
- [Pengujian API backend](docs/backend-api-testing.md)
- [Uji alur sewa](docs/uat-alur-sewa.md)
- [Perbandingan foto kondisi](docs/damage-comparison/prompt.md)
- [Chatbot asisten sewa](docs/chatbot/README.md)

## Troubleshooting

| Gejala | Penyebab dan solusi |
| --- | --- |
| Browser di Windows menampilkan "can't reach this page" padahal `npm run dev` jalan di WSL | Penerusan `localhost` dari Windows ke WSL sedang macet. Jalankan `wsl --shutdown` di PowerShell lalu buka ulang WSL, atau isi `networkingMode=mirrored` di bagian `[wsl2]` pada `%UserProfile%\.wslconfig` |
| `Another next dev server is already running` | Ada `npm run dev` lain yang masih jalan. Hentikan prosesnya (Ctrl+C di terminal itu) atau buka alamat yang disebut di pesan |
| `prisma migrate deploy` gagal di migrasi `knowledge_chunks_pgvector` | Ekstensi `vector` belum tersedia. Aktifkan di Supabase (Database → Extensions) atau pakai image `pgvector/pgvector` |
| Chatbot lambat atau sering jatuh ke Groq | Model Gemini yang dipakai sedang kelebihan beban (HTTP 503). Gunakan `gemini-3.5-flash-lite` untuk `LLM_MODEL_LIGHT` dan `LLM_MODEL_REC` |
| Chatbot tidak muncul | Widget hanya tampil untuk pengguna yang sudah login, dan tidak pernah di halaman login atau daftar |

## Alur kontribusi

1. Buat branch dari `main` dengan awalan `feat/`, `fix/`, `docs/`, atau `chore/`.
2. Buka pull request ke `main`. CI harus hijau: lint dan build frontend, build backend, migrasi ke database kosong, dan test backend.
3. Jangan commit `backend/.env`. `backend/.env.example` hanya berisi placeholder, tanpa API key atau URL database asli.
