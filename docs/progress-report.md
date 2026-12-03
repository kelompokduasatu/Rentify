# Progres Rentify

Pembaruan 3 Desember 2026. Status fitur mengacu pada branch `main` di commit `1d8c3af`. [Kembali ke halaman kelompok]({{ '/' | relative_url }}).

## Fitur di `main`

| Bagian | Yang tersedia |
| --- | --- |
| Akun dan profil | Masuk dan daftar, profil pribadi, serta halaman profil publik. Alur registrasi menggunakan simulasi face liveness. |
| Katalog dan armada | Katalog, pencarian, filter, dan detail kendaraan. Host dapat menambah dan mengedit kendaraan serta melihat pesanan masuk. |
| Booking dan pembayaran | Penyewa memilih tanggal dan meninjau estimasi sewa. Simulasi mendukung skenario gagal dan berhasil. Pembayaran riil dan QRIS masuk rencana [integrasi payment gateway](https://github.com/kelompokduasatu/Rentify/issues/25). |
| Serah terima dan pengembalian | Penyewa dan Host dapat menyimpan dan melihat foto kondisi untuk sudut yang tersedia. Host dapat memulai dan menyelesaikan sewa. |
| Riwayat dan ulasan | Pesanan selesai muncul di riwayat. Penyewa dan Host dapat memberi ulasan setelah sewa selesai. |

## Evaluasi foto

`main` sudah memiliki skema hasil, sampel foto, skrip evaluasi, dan adapter Ollama lokal. Ringkasan hasil uji, adapter Gemini, dan panel analisis pada detail pesanan Host masih dalam rangkaian review [PR #60](https://github.com/kelompokduasatu/Rentify/pull/60), [PR #61](https://github.com/kelompokduasatu/Rentify/pull/61), dan [PR #62](https://github.com/kelompokduasatu/Rentify/pull/62).

## Pengujian dan pekerjaan lanjutan

Uji internal alur sewa dengan akun penyewa dan Host berhasil dari pencarian sampai ulasan. Skenarionya mencakup pembayaran gagal, percobaan ulang yang berhasil, penyimpanan foto kondisi, dan tampilan detail pesanan di ponsel. [Catatan uji](https://github.com/kelompokduasatu/Rentify/pull/63/files) dapat dipakai sebagai panduan untuk [UAT dengan calon pengguna](https://github.com/kelompokduasatu/Rentify/issues/30).

- [Verifikasi dokumen e-KYC](https://github.com/kelompokduasatu/Rentify/issues/19) dan [face liveness](https://github.com/kelompokduasatu/Rentify/issues/20) masih dalam pengembangan.
- [Chatbot asisten sewa](https://github.com/kelompokduasatu/Rentify/issues/28) dan [pelacakan GPS](https://github.com/kelompokduasatu/Rentify/issues/27) tercatat sebagai pekerjaan lanjutan.
