# Fitur 10: Evaluasi dengan golden set

_Milestone: M6 · Target: setelah demo · PIC: belum ditentukan · Desain: [Pengujian dan evaluasi](../design-chatbot.md#pengujian-dan-evaluasi)_

## Tujuan

Mengukur kualitas chatbot secara berulang setiap kali prompt, model, atau bobot skor berubah, supaya perbaikan tidak merusak hal yang sudah benar.

## Tugas

- [ ] Tulis `backend/eval/golden.jsonl` berisi 80 kasus: 30 FAQ dan kebijakan, 30 rekomendasi, 20 adversarial. Tanggal ditulis relatif (`{H+7}` = tujuh hari dari hari evaluasi).
- [ ] Siapkan database evaluasi terpisah yang diisi data seed demo, supaya ID yang diharapkan stabil.
- [ ] Buat script `npm run eval`: jalankan setiap kasus, periksa tool dan argumen yang dipanggil, kondisi `mustSatisfy`, dan jumlah ID karangan.
- [ ] Nilai faithfulness jawaban FAQ dengan juri dari model berbeda dari yang dinilai (misalnya Gemini menilai keluaran Groq).
- [ ] Cetak ringkasan metrik dan bandingkan dengan target di desain.
- [ ] Tinjau manual 20% sampel setiap kali evaluasi dijalankan.
- [ ] Tetapkan ambang retrieval [fitur 06](06-jawaban-faq-rag.md) dari hasil evaluasi pertama.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/eval/golden.jsonl` | Baru |
| `backend/eval/` (script evaluasi) | Baru |
| `backend/package.json` | Diubah: script `eval` |

## Bergantung pada

- Fitur 01–06 sudah berjalan.

## Selesai bila

- [ ] ID kendaraan karangan 0 dan pelanggaran filter keras 0.
- [ ] Faithfulness FAQ dan ketepatan pemilihan tool minimal 90%.
- [ ] Penolakan benar pada kasus adversarial minimal 95%.
- [ ] Latensi p95 sampai token pertama di bawah 4 detik, dan total di bawah 8 detik.

## Cara menguji

Jalankan `npm run eval` di `backend/` dengan database evaluasi. Script ini memanggil LLM dan memakai kuota, jadi dijalankan manual, bukan di CI.