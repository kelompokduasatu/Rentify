# Fitur 03: Rekomendasi kendaraan

_Milestone: M1 (filter, skor harga dan rating), M5 (skor semantik) · Target M1: Selasa malam–Rabu pagi · PIC: belum ditentukan · Desain: [Tool dan rekomendasi](../design-chatbot.md#tool-dan-rekomendasi), [Data seed dan skenario demo](../design-chatbot.md#data-seed-dan-skenario-demo)_

## Tujuan

Mencari kendaraan yang benar-benar tersedia, memberi peringkat, dan menampilkan maksimal 3 kartu yang datanya berasal dari database, bukan dari teks LLM.

## Tugas

Sebelum demo (M1):

- [ ] Pindahkan `getVehicleRatingsMap` dari `vehicleRoutes.ts` ke `lib/vehicleRatings.ts`, lalu impor kembali di `vehicleRoutes.ts` tanpa mengubah perilaku API.
- [ ] Buat `tools/cariKendaraan.ts` dengan skema argumen dari desain (`city`, `kategori`, `transmisi`, `maxPrice`, `minCapacity`, `search`, `kebutuhan`, `tanggal_mulai`, `tanggal_selesai`).
- [ ] Buat fungsi murni `buildChatVehicleWhere(args)`: ubah angka menjadi string, validasi dengan `parseVehicleListQuery`, susun filter dengan `buildVehicleWhereClause`, tambahkan syarat tidak bentrok dan alias kota DIY.
- [ ] Validasi tanggal dengan `parseDateOnlyUtc`: berpasangan, tidak di masa lalu, durasi 1–90 hari.
- [ ] Ambil maksimal 20 kandidat, beri skor harga dan rating (rata-rata Bayes), kembalikan 5 teratas dengan field ringkas, tanpa data Host, deskripsi dipotong 200 karakter dan dibungkus `<vehicle_data>`.
- [ ] Toleransi budget: bila kosong karena `maxPrice`, coba lagi dengan +10% dan tandai `toleransiBudget: true`. Bila tetap kosong, kembalikan `{ total: 0, filterDipakai }`.
- [ ] Buat `tools/tampilkanRekomendasi.ts`: terima 1–3 `{ vehicleId, alasan }`, buang ID di luar hasil tool giliran itu, bangun kartu dari data hasil tool.
- [ ] Tambahkan 8 kendaraan dan 3 pemesanan dari desain ke `prisma/seed.ts`, plus foto (atau pakai ulang `hrv.webp` dan `yaris.webp`).

Setelah demo (M5):

- [ ] Model `VehicleEmbedding` dan migrasinya (setelah ekstensi `vector` aktif, lihat [fitur 06](06-jawaban-faq-rag.md)).
- [ ] Buat embedding deskripsi setelah `POST` atau `PATCH /api/vehicles` berhasil, tanpa menunggu dan tanpa menggagalkan penyimpanan.
- [ ] Script `npm run embed:vehicles` untuk mengisi yang belum ada atau yang hash-nya berubah.
- [ ] Aktifkan skor semantik (bobot 0,40) dari argumen `kebutuhan`.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/chat/tools/cariKendaraan.ts` | Baru |
| `backend/src/chat/tools/tampilkanRekomendasi.ts` | Baru |
| `backend/src/lib/vehicleRatings.ts` | Baru, dipindah dari `vehicleRoutes.ts` |
| `backend/src/routes/vehicleRoutes.ts` | Diubah: impor `getVehicleRatingsMap` |
| `backend/prisma/seed.ts` | Diubah: kendaraan dan pemesanan demo |
| `backend/src/__tests__/chatTools.test.ts` | Baru |

## Bergantung pada

- [01 Endpoint chat dan orchestrator](01-endpoint-chat.md) untuk menjalankan tool.

## Selesai bila

- [ ] Unit test 1–5 di desain lolos: syarat bentrok, alias Jogja, argumen bertipe number, validasi tanggal, penyaring ID.
- [ ] Skenario demo 2 menampilkan Innova dan Avanza, tanpa Xpander dan Hiace.
- [ ] Skenario demo 4 mengembalikan hasil kosong dengan penjelasan filternya.
- [ ] Respons `GET /api/vehicles` tetap sama seperti sebelum `getVehicleRatingsMap` dipindah.

## Cara menguji

`npm run build` lalu `node --test dist/__tests__/*.test.js` di `backend/`, kemudian skenario demo 2 dan 4 lewat `curl` atau widget.