# Fitur 09: Detail dan perbandingan kendaraan

_Milestone: M5 · Target: setelah demo · PIC: belum ditentukan · Desain: [Tool dan rekomendasi](../design-chatbot.md#tool-dan-rekomendasi)_

## Tujuan

Menjawab pertanyaan tentang satu kendaraan tertentu atau membandingkan 2–3 kendaraan, misalnya "Bandingkan Avanza sama Innova", dari data nyata.

## Tugas

- [ ] Pisahkan logika detail di `GET /api/vehicles/:id` menjadi fungsi di `lib/` supaya bisa dipakai route dan tool.
- [ ] Buat `tools/getVehicleDetails.ts` dengan argumen `vehicleId` (integer): spesifikasi, rating, dan tanggal terpakai, tanpa data pribadi Host.
- [ ] Buat `tools/compareVehicles.ts` dengan argumen `vehicleIds` atau `names` (2–3 item). Nama dicari lewat `search`; bila satu nama cocok dengan lebih dari satu kendaraan, kembalikan daftar kandidat supaya chatbot bertanya.
- [ ] Masukkan ID hasil kedua tool ke himpunan ID yang boleh ditampilkan sebagai kartu.
- [ ] Daftarkan kedua tool ke orchestrator dan perbarui system prompt bila perlu.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/chat/tools/getVehicleDetails.ts` | Baru |
| `backend/src/chat/tools/compareVehicles.ts` | Baru |
| `backend/src/lib/` (fungsi detail kendaraan) | Baru, dipisah dari `vehicleRoutes.ts` |
| `backend/src/routes/vehicleRoutes.ts` | Diubah: memakai fungsi di `lib/` |

## Bergantung pada

- [03 Rekomendasi kendaraan](03-rekomendasi-kendaraan.md) untuk aturan himpunan ID dan kartu.

## Selesai bila

- [ ] "Bandingkan Avanza sama Innova" menghasilkan perbandingan dengan harga dan kapasitas yang sama dengan database.
- [ ] "Bandingkan Toyota sama Honda" membuat chatbot bertanya kendaraan mana yang dimaksud.
- [ ] Respons `GET /api/vehicles/:id` tetap sama setelah logikanya dipindah.

## Cara menguji

Jalankan kedua pertanyaan di atas lewat widget, lalu cocokkan angka di jawaban dengan halaman detail kendaraan.