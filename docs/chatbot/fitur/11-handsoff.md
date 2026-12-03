# Fitur 11: Handoff ke tim Rentify

_Milestone: menunggu modul lain · Target: setelah halaman bantuan ada · PIC: belum ditentukan · Desain: [Tool dan rekomendasi](../design-chatbot.md#tool-dan-rekomendasi), [Pertanyaan terbuka](../design-chatbot.md#pertanyaan-terbuka-dan-sumber)_

## Tujuan

Mengarahkan pengguna ke manusia untuk komplain, sengketa, atau pertanyaan yang tidak ada di basis pengetahuan, alih-alih chatbot menebak.

## Tugas

- [ ] Tunggu halaman bantuan atau fitur Admin *Handle Disputes* tersedia, dan keputusan tim soal siapa yang menerima handoff.
- [ ] Buat `tools/handoffToHuman.ts` dengan argumen `reason`, yang mengembalikan tautan halaman bantuan.
- [ ] Daftarkan tool ke orchestrator dan tambahkan aturan di system prompt: tawarkan handoff saat `search_knowledge` kosong, atau saat pengguna menyampaikan komplain dan sengketa.
- [ ] Bila handoff mencatat laporan, simpan `reason` setelah masking ([fitur 05](05-keamanan.md)).

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/chat/tools/handoffToHuman.ts` | Baru |
| `backend/src/chat/prompt.ts` | Diubah: aturan handoff |

## Bergantung pada

- Halaman bantuan atau fitur Admin *Handle Disputes* (modul lain).
- [06 Jawaban FAQ dengan RAG](06-jawaban-faq-rag.md) untuk mendeteksi pertanyaan yang tidak terjawab.

## Selesai bila

- [ ] "Mau komplain, kendaraannya rusak" dijawab dengan tautan ke halaman bantuan.
- [ ] Pertanyaan kebijakan yang tidak ada di basis pengetahuan diakhiri tawaran handoff.

## Cara menguji

Jalankan kedua pesan di atas lewat widget dan pastikan tautan mengarah ke halaman bantuan yang benar.