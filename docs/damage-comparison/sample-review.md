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

## Hasil uji model lokal

Empat pasangan foto di atas diuji pada 3 Desember 2026 dengan Ollama 0.40.19 dan `qwen3-vl:2b-instruct` (digest `afc393e3572c07db0bc84aa460d928a16c75f3fbb9ca9e0dccc4fbd2dafb573e`). Kedua percobaan memakai prompt yang sama, temperatur 0, konteks 4096 token, dan batas waktu 180 detik per pasangan.

| Kasus | Mode JSON biasa | JSON Schema | Tinjauan |
| --- | --- | --- | --- |
| Goresan baru | JSON tidak valid | `POSSIBLE_NEW_DAMAGE` · `SCRATCH` | Label cocok dengan acuan. Penjelasan menyebut retakan dan hanya menunjuk lokasi umum di bodi. |
| Goresan yang sudah ada | Status di luar kontrak | `NO_VISIBLE_CHANGE` | Sesuai acuan. |
| Tanpa perubahan | Status di luar kontrak | `NO_VISIBLE_CHANGE` | Sesuai acuan. |
| Kendaraan berbeda | Status di luar kontrak | `NO_VISIBLE_CHANGE` | Salah. Acuannya `INSUFFICIENT_EVIDENCE` · `VIEW_MISMATCH`. |

Dengan [JSON Schema](https://docs.ollama.com/capabilities/structured-outputs) yang dihasilkan dari kontrak backend, respons yang lolos validasi naik dari 0/4 ke 4/4. Evaluasi otomatis mencocokkan label 3/4. Tinjauan manual juga menemukan penjelasan yang bertentangan dengan label `SCRATCH`. Empat pasangan ini belum cukup untuk mengukur akurasi pada foto lapangan. Uji berikutnya perlu menambah pasangan kendaraan berbeda, sudut tidak sejajar, dan pantulan sebelum model dipakai pada alur inspeksi.

## Menguji Gemini tanpa runtime model lokal

Simpan `GEMINI_API_KEY` di lingkungan backend atau di `backend/.env` yang diabaikan Git. Isi `DAMAGE_GEMINI_MODEL` dengan ID model Gemini pilihan tim yang mendukung input gambar dan respons terstruktur. Client Gemini dapat dipakai ulang untuk fitur lain dengan prompt berbeda.

Dari root repo, jalankan perintah berikut jika konfigurasi ada di `backend/.env`. Jika kedua variabel sudah tersedia di lingkungan proses, jalankan perintah Node tanpa `--env-file`.

```powershell
npm --prefix backend run build
node --env-file=backend/.env backend/dist/scripts/evaluateDamageComparison.js --adapter ./backend/dist/scripts/damage-adapters/gemini.js > damage-results-gemini.json
```

Perintah ini mengirim empat pasangan foto sampel dari [`cases.json`](cases.json) ke Gemini. Evaluator memakai prompt inspeksi yang sama dan tetap memvalidasi hasil dengan kontrak backend. Bandingkan label dan periksa penjelasannya, terutama pada goresan baru dan kendaraan berbeda. Pada uji awal dengan `gemini-3.5-flash-lite`, empat respons valid dan keempat label sesuai acuan, termasuk `VIEW_MISMATCH` untuk kendaraan berbeda.

## Uji dashboard Host

Atur `DAMAGE_COMPARISON_ENABLED=true`, `DAMAGE_GEMINI_MODEL`, dan `GEMINI_API_KEY` di backend pengujian. Buka pesanan selesai sebagai Host yang memiliki kendaraan tersebut. Pada sudut dengan foto serah terima dan pengembalian yang lengkap, pilih **Analisis foto**. Hasil muncul di bawah pasangan foto. Jika bukti kurang, dashboard menampilkan alasannya. Tindakan ini tidak mengubah status pesanan atau menyimpan hasil analisis.
