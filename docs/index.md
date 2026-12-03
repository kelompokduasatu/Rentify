# Rentify — Smart P2P Vehicle Sharing

Platform penyewaan kendaraan berbasis **peer-to-peer (P2P)** yang berperan sebagai perantara terpercaya antara pemilik kendaraan (*Host*) dan penyewa (*Guest*), dilengkapi verifikasi biometrik *Active Face Liveness*, asisten AI berbasis RAG, serta arsitektur *cloud-native* terkontainerisasi.

> **Video Demo:** [Tonton Demo Rentify di YouTube](https://youtu.be/p-ZB0_7ohJY)  
> **Dokumentasi Terkait:** [Panduan API & Pengujian](./backend-api-testing.md) · [Laporan Progress](./progress-report.md)

---

## Identitas Tim — Kelompokduasatu

- **Rakan Hendian Ramadhan** (`24/540158/TK/59909`) — *Project Manager, Cloud Engineer*
- **Stella Florencia Doulim** (`24/542739/TK/60285`) — *UI/UX Designer, Software Engineer*
- **Rian Prasetya Munaji** (`24/545573/TK/60702`) — *AI Engineer, Software Engineer*

**Project Senior Project TI**  
Departemen Teknik Elektro dan Teknologi Informasi (DTETI), Fakultas Teknik, Universitas Gadjah Mada

---

## 1. Latar Belakang & Rumusan Masalah

### Latar Belakang
Banyak kendaraan pribadi menganggur berbulan-bulan (*idle assets*) sementara biaya perawatan dan pajak tetap berjalan. Model sewa P2P membuka peluang pendapatan pasif bagi *Host* dan tarif yang lebih terjangkau bagi *Guest*, namun terhambat oleh tiga kendala utama:
1. **Risiko Identitas Palsu & Penggelapan:** Tanpa verifikasi biometrik, penyewa fiktif mudah menyalahgunakan akun.
2. **Krisis Kepercayaan (*Trust Deficit*):** Tidak ada perantara terpercaya maupun rekam jejak reputasi dua arah.
3. **Sistem Konvensional Tidak Skalabel:** Pencatatan manual rentan *double-booking* dan gagal menangani lonjakan trafik.

### Rumusan Permasalahan
1. Bagaimana mengimplementasikan sistem autentikasi *Host* & *Guest* yang efisien, aman, dan meminimalisir pemalsuan identitas?
2. Bagaimana membangun mekanisme kepercayaan dua arah antara pemilik kendaraan dan penyewa dalam transaksi P2P?
3. Bagaimana merancang arsitektur sistem sewa yang dinamis, terisolasi, dan elastis untuk menangani data besar serta trafik tinggi?

---

## 2. Solusi & Fitur Utama

```mermaid
flowchart LR
    A[Registrasi + Active Face Liveness] --> B[Host Listing Armada]
    B --> C[Katalog Publik & Multi-Filter]
    C --> D[Instant Booking & Simulasi Bayar]
    D --> E[Sewa Selesai]
    E --> F[Rating & Review Terverifikasi]
```

| Fitur | Ringkasan Implementasi |
|---|---|
| **Active AI Face Liveness** | Pemindaian wajah interaktif via webcam saat registrasi menggunakan **MediaPipe Face Landmarker** di browser. |
| **Rentify Chatbot Assistant** | Asisten sewa berbasis AI (*RAG + database tools*) dengan *Multi-Provider LLM Router* (**Gemini → Groq**). |
| **Host Fleet Management** | Dashboard *Host* untuk mendaftarkan, mengedit, dan memantau armada serta pesanan masuk. |
| **Katalog & Dynamic Detail** | Etalase kendaraan dengan URL unik (`/vehicles/[id]`), galeri foto, spesifikasi, dan profil *Host*. |
| **Instant Booking & Payment** | Kalkulasi tarif otomatis, validasi *anti double-booking* di server, dan simulasi pembayaran instan. |
| **Pencarian & Multi-Filter** | Filter reaktif (merk/kota, kategori, transmisi, harga, ketersediaan) yang tersinkronisasi ke URL. |
| **Profil & Sistem Reputasi** | Badge `VERIFIED`, riwayat sewa, serta rating & ulasan khusus transaksi berstatus `COMPLETED`. |

---

## 3. Arsitektur & 3 Pilar Teknologi

```mermaid
flowchart LR
    subgraph Client["Client (Browser)"]
        UI["Next.js 16 UI (React 19)"]
        AI["MediaPipe Face Landmarker\n(WASM + WebGL GPU/CPU)"]
    end

    subgraph EC2["AWS EC2 (t3.micro) — Nginx Reverse Proxy"]
        NX["Nginx Reverse Proxy"]
        subgraph Docker["Docker Bridge Network"]
            FE["Frontend Container :3000\nNext.js Standalone"]
            BE["Backend Container :4000\nExpress + TypeScript"]
        end
    end

    subgraph Cloud["Managed Cloud Services"]
        DB[("PostgreSQL\nSupabase + PgBouncer")]
        ST[("Object Storage\nSupabase Storage")]
        LLM["LLM Router\nGemini → Groq"]
    end

    UI <-->|HTTPS| NX
    UI --> AI
    NX --> FE
    NX --> BE
    FE <-->|http://backend:4000| BE
    BE <-->|Prisma ORM| DB
    BE <-->|Upload/Serve| ST
    BE <-->|RAG + Tools| LLM
```

### Pilar 1: Artificial Intelligence (AI)
- **Active Face Liveness Detection:** Dijalankan di sisi *client* menggunakan model **MediaPipe Face Landmarker** (*WASM + WebGL GPU/CPU*) untuk membaca ekspresi dan gerakan wajah secara *real-time* tanpa mengirim video mentah ke server.
- **Rentify Chatbot Assistant:** Memanggil *tools* langsung ke database Rentify dan dokumen relevan (*RAG*), dilengkapi **Multi-Provider LLM Router** (otomatis berpindah dari **Gemini → Groq** saat terjadi gangguan atau batas kuota) serta *guardrails* (masking data pribadi, *rate limit* & kuota harian, dan validasi otomatis agar angka/harga cocok dengan data asli sistem).
- **Prototype Damage Report:** Eksplorasi analisis kondisi kendaraan menggunakan Gemini API.

### Pilar 2: Jaringan Komputer
- **Protokol & Keamanan Transport:** Komunikasi RESTful HTTP/HTTPS dengan batas payload **5 MB**, *strict CORS*, status code semantik, serta autentikasi *Credentials* (`bcrypt` cost 12, `Zod`, dan JWT di `HttpOnly` cookie).
- **Isolasi Container Networking:** Komunikasi internal antar-layanan melalui **Docker Bridge Network** & *internal DNS* (`http://backend:4000`), disertai **Health Probe** tiap 10 detik.
- **Reverse Proxy:** **Nginx** terpasang di AWS EC2 untuk merutekan *request* eksternal ke container frontend atau backend secara aman.

### Pilar 3: Komputasi Awan
- **Multi-Stage Docker Build:** Frontend 3-stage (`node:22-alpine` + `standalone`) dan Backend 2-stage (`node:22-slim` + `prisma generate`).
- **Managed Cloud Services (PaaS/DBaaS):** **Supabase PostgreSQL + PgBouncer** (pemisahan *pooled connection* untuk trafik tinggi dan *direct connection* untuk migrasi) serta **Supabase Object Storage** (`vehicle-photos`) agar container tetap *stateless*.
- **Deployment:** Berjalan di **AWS EC2 (`t3.micro`)**.

---

## 4. Perancangan Basis Data (ERD Ringkas)

```mermaid
erDiagram
    User ||--o{ Vehicle : "mendaftarkan (HOST)"
    User ||--o{ Booking : "menyewa (GUEST)"
    User ||--o{ Review : "memberi ulasan"
    Vehicle ||--o{ Booking : "dipesan"
    Booking ||--o| Payment : "dibayar"
    Booking ||--o{ ConditionReport : "cek kondisi"
    Booking ||--o{ Review : "diulas"
```

- **User:** Autentikasi berbasis *Credentials* (email & `passwordHash` bcrypt) dengan peran `HOST`, `GUEST`, atau `ADMIN` serta status `verificationStatus`.
- **Booking & Payment:** Validasi *anti double-booking* dilakukan di sisi server sebelum reservasi dikonfirmasi.
- **ConditionReport:** Disiapkan untuk pencatatan kondisi kendaraan (*check-in* / *check-out*).

---

## 5. CI/CD & Pengujian

- **CI/CD Pipeline (`.github/workflows/main.yml`):** Otomatis berjalan pada setiap `push` dan `pull_request` ke branch `main`:
  - **Job Frontend:** Install dependensi, ESLint, dan `next build`.
  - **Job Backend:** Menjalankan container **PostgreSQL 18** nyata di CI, `prisma generate`, kompilasi TypeScript (`strict: true`), `prisma migrate deploy`, dan menjalankan *automated tests*.
- **Pengujian:** Mencakup *automated unit & HTTP guard tests* untuk modul kendaraan, *query filter*, *booking*, pembayaran, dan *review*, serta uji kontrak API autentikasi.
