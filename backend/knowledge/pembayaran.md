# Pembayaran

## Apakah pembayaran di Rentify sungguhan?

Tidak. Pembayaran di Rentify saat ini masih simulasi (pembayaran dummy untuk keperluan demo dan pengujian). Tidak ada uang yang ditagihkan: saldo e-wallet tidak terpotong, rekening tidak didebit, dan tidak ada transfer yang benar-benar terjadi. Jangan masukkan data pembayaran asli seperti nomor kartu, PIN, kata sandi, atau kode OTP.

Simulasi ini hanya mengubah status pemesanan di aplikasi supaya alur sewa bisa dicoba dari awal sampai akhir.

## Cara menjalankan simulasi pembayaran

Setelah pemesanan dibuat, buka halaman pemesanan yang masih berstatus menunggu pembayaran. Di bagian Simulasi pembayaran, pilih metode simulasi (virtual account, e-wallet, atau transfer bank), pilih skenario simulasi (berhasil atau gagal), lalu tekan tombol Jalankan simulasi. Hanya pemesanan yang masih menunggu pembayaran yang bisa disimulasikan.

Bila skenario berhasil, pemesanan menjadi terkonfirmasi. Bila skenario gagal, pemesanan tetap berstatus menunggu pembayaran dan simulasi bisa dijalankan lagi.

## Total biaya sewa

Total biaya sewa = harga per hari × jumlah hari sewa. Contoh: kendaraan dengan harga per hari tertentu yang disewa 2 hari totalnya dua kali harga per harinya. Harga per hari ditentukan oleh Host dan tampil di katalog serta halaman detail kendaraan. Karena pembayaran masih simulasi, total ini tidak benar-benar ditagihkan.

## Status pemesanan

Status pemesanan (booking) di Rentify:

- Menunggu pembayaran (PENDING): pemesanan sudah dibuat, simulasi pembayaran belum berhasil.
- Terkonfirmasi (CONFIRMED): simulasi pembayaran berhasil.
- Berjalan (ONGOING): masa sewa sudah dimulai oleh Host saat serah terima kendaraan.
- Selesai (COMPLETED): masa sewa diselesaikan oleh Host.
- Dibatalkan (CANCELLED): pemesanan dibatalkan oleh Guest atau Host.

Status bisa dilihat di halaman pemesanan saya.
