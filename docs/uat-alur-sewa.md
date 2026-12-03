# Uji awal penerimaan alur sewa Rentify

Pengujian internal pada 3 Desember 2026 memakai `main` di commit `1d8c3af`, browser Chromium, dan PostgreSQL 18 lokal. Database dibuat kosong sebelum empat migrasi diterapkan. Pengujian menggunakan satu akun penyewa, satu akun Host, dan data sampel repo.

| Skenario | Langkah dan hasil yang diamati |
| --- | --- |
| Pencarian dan pemesanan | Penyewa mencari `Yaris` dan menekan **Terapkan**. Katalog menampilkan Toyota Yaris. Sewa 7–9 Desember 2026 menampilkan 2 hari × Rp350.000, total Rp700.000. Pesanan baru berstatus **Menunggu pembayaran**. |
| Pembayaran simulasi gagal | Pilih **Pembayaran gagal** dan jalankan simulasi. Pesan kegagalan muncul, pesanan tetap **Menunggu pembayaran**, dan tombol simulasi masih bisa digunakan. |
| Pembayaran ulang berhasil | Pilih **Pembayaran berhasil** pada pesanan yang sama. Pesanan menjadi **Terkonfirmasi**, dan Host melihat pesanan di dashboard. |
| Serah terima | Penyewa menyimpan satu foto sisi kiri saat serah terima. Host melihat foto tersebut, memilih **Mulai sewa**, dan status berubah menjadi **Sedang berlangsung**. |
| Pengembalian | Host menyimpan foto sisi kiri saat pengembalian dan memilih **Selesaikan sewa**. Pesanan menjadi **Selesai** dan kedua foto masih tampil. |
| Riwayat dan ulasan | Host dan penyewa masing-masing mengirim satu ulasan. Penyewa menemukan pesanan selesai di riwayat dan ulasannya tetap tampil setelah halaman dimuat ulang. |
| Tampilan ponsel | Detail pesanan selesai diperiksa pada viewport 390 px. Ulasan dan kedua foto tampil tanpa gulir horizontal. |

Pemeriksaan database mengonfirmasi `COMPLETED`, pembayaran simulasi `PAID` Rp700.000, satu foto tersimpan untuk masing-masing tahap, dan dua ulasan. Tidak ada penghambat pada skenario yang dijalankan. Pembayaran memakai simulasi aplikasi.

## Uji dengan peserta

Minta satu calon penyewa dan satu calon Host menjalankan alur yang sama menggunakan akun uji. Berikan tujuan tiap peran dan amati apakah mereka bisa menyelesaikannya tanpa bantuan. Catat tahap yang membuat peserta berhenti, pesan yang membingungkan, serta langkah untuk mengulang temuan. Pengujian dengan peserta masih terbuka di [issue #30](https://github.com/kelompokduasatu/Rentify/issues/30).
