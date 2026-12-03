# Fitur 01: Endpoint chat dan orchestrator

_Milestone: M1 · Target: Selasa malam–Rabu pagi · PIC: belum ditentukan · Desain: [Kontrak API](../design-chatbot.md#kontrak-api), [Tool dan rekomendasi](../design-chatbot.md#tool-dan-rekomendasi), [System prompt](../design-chatbot.md#system-prompt)_

## Tujuan

Menerima pesan pengguna, menjalankan loop LLM dan tool, lalu mengirim jawaban lewat streaming SSE. Semua fitur lain dipanggil dari sini.

## Tugas

- [ ] Buat `routes/chatRoutes.ts` dengan `POST /api/chat`; validasi body dengan `zod` (`sessionId` opsional, `message` 1–1.000 karakter).
- [ ] Pasang `app.use("/api/chat", chatRoutes)` di `index.ts` setelah route kendaraan, dan tambahkan ke daftar `endpoints` di `GET /`.
- [ ] Buat `chat/prompt.ts`: system prompt dari desain, dengan `{HARI_INI}` diisi tanggal WIB setiap permintaan.
- [ ] Buat `chat/config.ts`: ID model, batas token, batas putaran, bobot skor.
- [ ] Buat `chat/orchestrator.ts`: kirim prompt, riwayat, dan skema tool ke LLM; jalankan tool yang diminta; ulangi maksimal 3 putaran; setelah itu panggil sekali lagi tanpa tool untuk jawaban akhir.
- [ ] Selesaikan semua putaran tool sebelum token pertama dikirim, lalu kirim event berurutan: `meta`, `cards` (bila ada), `token`, `done`.
- [ ] Cocokkan angka Rupiah di jawaban dengan data hasil tool; bila tidak cocok, kirim event `revise` berisi teks aman tanpa angka.
- [ ] Error sebelum stream dimulai dikirim sebagai JSON `{ success: false, message }` dengan status HTTP; setelah stream dimulai, sebagai event `error`.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/routes/chatRoutes.ts` | Baru |
| `backend/src/chat/orchestrator.ts` | Baru |
| `backend/src/chat/prompt.ts` | Baru |
| `backend/src/chat/config.ts` | Baru |
| `backend/src/index.ts` | Diubah: mounting route dan daftar endpoint |

## Bergantung pada

- [02 Router LLM dan kuota](02-router-llm.md) untuk memanggil model.
- [03 Rekomendasi kendaraan](03-rekomendasi-kendaraan.md) untuk tool pertama.

## Selesai bila

- [ ] "Halo" dijawab tanpa memanggil tool.
- [ ] Skenario demo 2 menghasilkan event `cards` sebelum `token` pertama.
- [ ] Tidak pernah ada lebih dari 3 putaran tool dalam satu giliran.
- [ ] Unit test 7 di desain lolos: body kosong atau lebih dari 1.000 karakter ditolak `400`.
- [ ] `npm run build` backend tanpa error.

## Cara menguji

```bash
curl -N -X POST http://localhost:4000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"Halo"}'
```

Jalur cadangan: bila streaming bermasalah sebelum demo, endpoint membalas JSON biasa `{ success, reply, vehicles }` dengan isi yang sama.