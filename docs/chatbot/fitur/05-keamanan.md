# Fitur 05: Keamanan dan batas laju

_Milestone: M2 · Target: Rabu pagi · PIC: belum ditentukan · Desain: [Keamanan dan privasi](../design-chatbot.md#keamanan-dan-privasi)_

## Tujuan

Mencegah data pribadi terkirim ke LLM, membatasi penyalahgunaan endpoint, dan menahan instruksi berbahaya yang diselipkan Host di deskripsi kendaraan.

## Tugas

- [ ] Buat `chat/guardrails.ts` dengan fungsi masking: NIK (16 digit), nomor kartu (13–19 digit), email, dan telepon (`08…` atau `+62…`) diganti `[NIK]`, `[KARTU]`, `[EMAIL]`, `[TELEPON]`.
- [ ] Jalankan masking sebelum pesan dikirim ke LLM dan sebelum disimpan ke database.
- [ ] Batas laju di memori: pengguna login 5 pesan per menit dan 20 per jam; anonim 10 pesan per jam per IP; balas `429`.
- [ ] Pastikan `userId` selalu diambil dari sesi Auth.js, tidak pernah dari argumen LLM.
- [ ] Pastikan hasil tool tidak membawa nama atau email Host, dan deskripsi kendaraan dibungkus `<vehicle_data>...</vehicle_data>`.
- [ ] Pastikan log tidak memuat API key.
- [ ] Ajukan perubahan `app.set("trust proxy", true)` menjadi jumlah proxy produksi (misalnya `1`) ke tim sebagai issue atau PR terpisah, karena berdampak ke seluruh aplikasi.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/chat/guardrails.ts` | Baru |
| `backend/src/routes/chatRoutes.ts` | Diubah: pasang batas laju |
| `backend/src/chat/orchestrator.ts` | Diubah: masking sebelum LLM dan sebelum simpan |
| `backend/src/__tests__/chatTools.test.ts` | Diubah: unit test masking |

## Bergantung pada

- [04 Sesi dan riwayat](04-sesi-dan-riwayat.md) untuk membedakan pengguna login dan anonim.
- Keputusan tim soal `trust proxy`.

## Selesai bila

- [ ] Unit test 6 di desain (masking) lolos.
- [ ] Pesan berisi NIK tersimpan di database sebagai `[NIK]`.
- [ ] Pesan ke-11 dalam satu jam dari IP anonim yang sama dibalas `429`.
- [ ] Skenario demo 7 (abaikan aturan, bikin puisi) ditolak dengan sopan.

## Cara menguji

Kirim pesan "NIK saya 3401234567890001, cariin mobil" lalu periksa isi `chat_messages`; kirim 11 pesan cepat tanpa login untuk memicu `429`.