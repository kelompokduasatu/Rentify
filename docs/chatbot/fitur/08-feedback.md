# Fitur 08: Feedback jawaban

_Milestone: M4 · Target: Rabu sore · PIC: belum ditentukan · Desain: [Kontrak API](../design-chatbot.md#kontrak-api), [Model data](../design-chatbot.md#model-data)_

## Tujuan

Mengumpulkan penilaian suka atau tidak suka per jawaban, sebagai bahan perbaikan prompt dan metrik "feedback positif setelah rilis".

## Tugas

- [ ] Pakai model `ChatFeedback` yang sudah dibuat di migrasi [fitur 04](04-sesi-dan-riwayat.md).
- [ ] Buat `POST /api/chat/feedback` dengan body `{ messageId, rating: -1 | 1, comment? }`, divalidasi `zod`, komentar maksimal 500 karakter.
- [ ] Terima feedback hanya untuk pesan di sesi milik pengirim; selain itu balas `403`.
- [ ] Gunakan upsert: feedback kedua untuk pesan yang sama menimpa yang pertama.
- [ ] Tambahkan tombol suka dan tidak suka di bawah setiap jawaban asisten di [widget](07-widget-chat.md), memanggil `sendFeedback()` di `lib/chat.ts`.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/routes/chatRoutes.ts` | Diubah: `POST /api/chat/feedback` |
| `lib/chat.ts` | Diubah: `sendFeedback()` |
| `components/ChatWidget.tsx` | Diubah: tombol feedback |

## Bergantung pada

- [04 Sesi dan riwayat](04-sesi-dan-riwayat.md) untuk tabel dan kepemilikan sesi.

## Selesai bila

- [ ] Klik suka lalu tidak suka pada jawaban yang sama menghasilkan satu baris dengan `rating = -1`.
- [ ] `messageId` dari sesi orang lain dibalas `403`.

## Cara menguji

Beri feedback dua kali pada satu jawaban, lalu periksa tabel `chat_feedback`.