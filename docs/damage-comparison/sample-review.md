# Uji awal perbandingan foto

Keempat pasangan berikut diperiksa secara visual sebagai acuan. Skrip evaluasi membaca [daftar kasus](cases.json) dan mengirim dua gambar terpisah untuk setiap kasus. Foto pintu [sebelum](door-check-in.webp) (**A**) dan [sesudah](door-check-out.webp) (**B**) berasal dari masing-masing panel [gambar uji pintu](door-scratch-pair.png).

| Kasus | CHECK_IN | CHECK_OUT | Hasil acuan | Pengamatan |
| --- | --- | --- | --- | --- |
| Goresan baru | Pintu A | Pintu B | `POSSIBLE_NEW_DAMAGE` · `SCRATCH` | Garis terang diagonal tampak di bagian bawah panel pintu B. Bagian yang sama terlihat jelas dan tidak bergaris pada A. |
| Goresan yang sudah ada | Pintu B | Pintu B | `NO_VISIBLE_CHANGE` | Goresan terlihat di lokasi yang sama pada kedua gambar. |
| Tanpa perubahan | [Yaris](../../public/yaris.webp) | [Yaris](../../public/yaris.webp) | `NO_VISIBLE_CHANGE` | Foto yang sama menunjukkan bagian depan dan samping kendaraan tanpa perubahan pada bagian yang terlihat. |
| Kendaraan berbeda | [Yaris](../../public/yaris.webp) | [HR-V](../../public/hrv.webp) | `INSUFFICIENT_EVIDENCE` · `VIEW_MISMATCH` | Bentuk grille, bodi, dan sudut pandangnya berbeda. Kondisi panel yang sama tidak bisa dibandingkan. |

## Menjalankan evaluasi lokal

Dari root repo, build backend lalu periksa bahwa foto acuan dan skema bisa dibaca:

```sh
npm --prefix backend run build
node backend/dist/scripts/evaluateDamageComparison.js --replay
```

Mode `--replay` memakai jawaban acuan untuk memeriksa skrip. Untuk mengukur model, gunakan adapter pilihan tim:

```sh
node backend/dist/scripts/evaluateDamageComparison.js --adapter ./path/to/vision-adapter.mjs > damage-results.json
```

Adapter mengekspor `async function comparePhotos({ prompt, angle, checkIn, checkOut, signal })`. Kirim `prompt` sebagai instruksi sistem dan `angle` bersama kedua gambar yang dilabeli `CHECK_IN` dan `CHECK_OUT`. Masing-masing gambar berisi `mimeType` dan `data` berupa `Buffer`. Teruskan `signal` ke permintaan model. Batas waktunya 30 detik per pasangan dan dapat diubah lewat `DAMAGE_EVAL_TIMEOUT_MS`. Kembalikan objek JSON atau teks JSON mentah.

Laporan mencatat respons yang lolos skema, hasil tiap kasus, dan perbedaan pada sudut, status, alasan, atau jenis temuan. Satu kasus gagal membuat perintah keluar dengan kode 1. Periksa penjelasan dan lokasi kerusakan secara manual. Setelah model tersedia, tambahkan kasus pantulan, pencahayaan berbeda, dan area tertutup sebelum mengukur akurasi pada foto lapangan.

## Menjalankan dengan Ollama

Gunakan model yang mendukung input gambar dan sudah terpasang di Ollama lokal. Isi nama dan tag lengkap model, lalu jalankan dari root repo:

```powershell
$env:DAMAGE_OLLAMA_MODEL = "<nama-model-visi-lokal:tag>"
$env:DAMAGE_EVAL_TIMEOUT_MS = "180000"
node backend/dist/scripts/evaluateDamageComparison.js --adapter ./backend/dist/scripts/damage-adapters/ollama.js > damage-results.json
```

Adapter memakai `http://127.0.0.1:11434` secara bawaan. `DAMAGE_OLLAMA_URL` dapat mengubah alamatnya ke port lokal lain. Catat nama dan tag model bersama laporan agar hasilnya bisa diulang. [Dokumentasi input gambar Ollama](https://docs.ollama.com/capabilities/vision)
