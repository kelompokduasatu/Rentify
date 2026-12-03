# Uji awal perbandingan foto

Keempat pasangan berikut diperiksa secara visual sebagai acuan. Gunakan input dan status yang sama untuk menguji model visi setelah integrasi. Potong [gambar uji pintu](door-scratch-pair.png) tepat di tengah sebelum mengirim kedua panel sebagai gambar terpisah. Panel kiri adalah **A** dan panel kanan adalah **B**.

| Kasus | CHECK_IN | CHECK_OUT | Hasil acuan | Pengamatan |
| --- | --- | --- | --- | --- |
| Goresan baru | Pintu A | Pintu B | `POSSIBLE_NEW_DAMAGE` · `SCRATCH` | Garis terang diagonal tampak di bagian bawah panel pintu B. Bagian yang sama terlihat jelas dan tidak bergaris pada A. |
| Goresan yang sudah ada | Pintu B | Pintu B | `NO_VISIBLE_CHANGE` | Goresan terlihat di lokasi yang sama pada kedua gambar. |
| Tanpa perubahan | [Yaris](../../public/yaris.webp) | [Yaris](../../public/yaris.webp) | `NO_VISIBLE_CHANGE` | Foto yang sama menunjukkan bagian depan dan samping kendaraan tanpa perubahan pada bagian yang terlihat. |
| Kendaraan berbeda | [Yaris](../../public/yaris.webp) | [HR-V](../../public/hrv.webp) | `INSUFFICIENT_EVIDENCE` · `VIEW_MISMATCH` | Bentuk grille, bodi, dan sudut pandangnya berbeda. Kondisi panel yang sama tidak bisa dibandingkan. |

Setelah model tersedia, tambahkan pasangan foto nyata dengan pantulan, pencahayaan berbeda, dan area tertutup. Catat respons aktual, kesesuaian dengan label acuan, dan kasus yang perlu ditinjau secara manual. Uji awal ini memeriksa contoh dan kontrak JSON. Akurasi model pada foto lapangan belum diukur.
