# Fitur 07: Widget chat

_Milestone: M4 · Target: Rabu sore · PIC: belum ditentukan · Desain: [Kontrak API](../design-chatbot.md#kontrak-api), [Struktur kode](../design-chatbot.md#struktur-kode)_

## Tujuan

Menyediakan panel chat di semua halaman yang menampilkan jawaban secara streaming beserta kartu kendaraan yang bisa diklik.

## Tugas

- [ ] Baca dokumentasi Next.js di `node_modules/next/dist/docs/` lebih dulu, sesuai `AGENTS.md`, karena versi 16 punya perubahan besar.
- [ ] Buat `lib/chat.ts`: `streamChat()` memanggil `${BACKEND_URL}/api/chat` dengan `fetch` dan `credentials: "include"`, membaca `ReadableStream`, dan memecah event `meta`, `cards`, `token`, `revise`, `done`, `error`.
- [ ] Buat `components/ChatWidget.tsx` sebagai client component: tombol mengambang, panel, daftar pesan, dan kolom input.
- [ ] Simpan `sessionId` dari event `meta` dan kirim kembali di pesan berikutnya.
- [ ] Tampilkan "Asisten sedang mengetik..." dan nonaktifkan input sampai token pertama datang.
- [ ] Tampilkan teks sedikit demi sedikit dari event `token`; ganti seluruh teks bila datang event `revise`.
- [ ] Render kartu dari event `cards` dengan `VehiclePhoto`, `vehiclePhotoUrl`, dan formatter `rupiah` dari `lib/format.ts`: foto, `merk_model`, harga per hari, rating, lokasi, `alasan`, dan tautan "Lihat detail" ke `/vehicles/[id]`.
- [ ] Tampilkan pesan ramah untuk event `error` dan status `429` atau `503`.
- [ ] Tampilkan 3 contoh pertanyaan saat panel pertama dibuka, dan teks kecil "Jangan tulis data pribadi di sini."
- [ ] Pasang `<ChatWidget />` sekali di `app/layout.tsx`.

## Berkas

| Berkas | Status |
| --- | --- |
| `lib/chat.ts` | Baru |
| `components/ChatWidget.tsx` | Baru |
| `app/layout.tsx` | Diubah: pasang widget |

## Bergantung pada

- [01 Endpoint chat dan orchestrator](01-endpoint-chat.md) dan [04 Sesi dan riwayat](04-sesi-dan-riwayat.md).
- [08 Feedback jawaban](08-feedback.md) untuk tombol suka/tidak suka.

## Selesai bila

- [ ] Ketujuh skenario demo berjalan lewat widget, tiga kali berturut-turut.
- [ ] Klik kartu membuka halaman detail kendaraan yang benar.
- [ ] `npm run build` dan `npm run lint` frontend lolos.

## Cara menguji

Jalankan backend dan `npm run dev` frontend, buka beranda, lalu jalankan skenario demo 1–7 secara berurutan dalam satu sesi.