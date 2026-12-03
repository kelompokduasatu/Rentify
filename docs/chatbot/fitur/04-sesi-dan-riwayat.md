# Fitur 04: Sesi dan riwayat percakapan

_Milestone: M2 · Target: Rabu pagi · PIC: belum ditentukan · Desain: [Model data](../design-chatbot.md#model-data), [Kontrak API](../design-chatbot.md#kontrak-api)_

## Tujuan

Menyimpan percakapan di server supaya chatbot ingat konteks pesan sebelumnya, dan memastikan setiap sesi hanya bisa dilanjutkan pemiliknya.

## Tugas

- [ ] Tambahkan model `ChatRole`, `ChatSession`, `ChatMessage`, dan `ChatFeedback` ke `schema.prisma`, serta `chatSessions ChatSession[]` ke model `User`; buat migrasinya. `ChatFeedback` ikut di migrasi ini supaya [fitur 08](08-feedback.md) tidak butuh migrasi lagi.
- [ ] Buat sesi baru bila `sessionId` kosong, dan kirim `sessionId` di event `meta`.
- [ ] Simpan setiap pesan `USER`, `ASSISTANT`, dan `TOOL`, beserta `provider`, `model`, `latencyMs`, dan jumlah token.
- [ ] Ambil 6 pesan terakhir dari database untuk dikirim ke LLM.
- [ ] Kepemilikan sesi: pengguna login hanya boleh melanjutkan sesi dengan `userId` miliknya. Pengunjung anonim mendapat cookie httpOnly `rentify_chat` berisi token acak; server menyimpan hash-nya di `anonTokenHash` dan mencocokkannya.
- [ ] Balas `403` untuk sesi milik orang lain dan `404` untuk sesi yang tidak ada.
- [ ] Buat `GET /api/chat/sessions/:id` untuk memuat riwayat, hanya bagi pemiliknya.
- [ ] Cookie memakai `SameSite=Lax` untuk pengembangan lokal.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/prisma/schema.prisma` | Diubah: model chat dan relasi `User` |
| `backend/prisma/migrations/<tanggal>_chat_sessions/` | Baru |
| `backend/src/routes/chatRoutes.ts` | Diubah: `GET /api/chat/sessions/:id` |
| `backend/src/chat/orchestrator.ts` | Diubah: baca dan simpan riwayat |

## Bergantung pada

- [01 Endpoint chat dan orchestrator](01-endpoint-chat.md).

## Selesai bila

- [ ] Setelah skenario demo 3, pesan lanjutan "besok di Jogja" dijawab dengan konteks motor dari pesan sebelumnya.
- [ ] Melanjutkan sesi orang lain dibalas `403`.
- [ ] `prisma migrate deploy` di CI lolos dengan migrasi baru.

## Cara menguji

Kirim dua pesan berturut-turut dengan `sessionId` dari event `meta` pertama, lalu ulangi pesan kedua dari browser lain (tanpa cookie) untuk memastikan ditolak.

Jalur cadangan: bila fitur ini belum selesai Rabu siang, frontend sementara mengirim 6 pesan terakhir di body, dan server belum menyimpan riwayat.