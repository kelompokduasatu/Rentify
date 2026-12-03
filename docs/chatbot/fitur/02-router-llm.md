# Fitur 02: Router LLM dan kuota

_Milestone: M1 (Gemini dan Groq), M6 (sisanya) · Target M1: Selasa malam · PIC: belum ditentukan · Desain: [LLM dan kuota](../design-chatbot.md#llm-dan-kuota)_

## Tujuan

Memanggil LLM dengan format OpenAI lewat `fetch`, dan tetap menjawab ketika penyedia utama gagal atau kuotanya habis.

## Tugas

Sebelum demo (M1):

- [ ] Buat `providers/llmClient.ts`: fungsi `chat({ model, messages, tools })` yang memanggil `<baseURL>/chat/completions` dengan timeout 15 detik.
- [ ] Tulis base URL sebagai konstanta: Gemini `https://generativelanguage.googleapis.com/v1beta/openai/`, Groq `https://api.groq.com/openai/v1/`.
- [ ] Buat `providers/router.ts`: coba Gemini; bila membalas `429`, `5xx`, atau timeout, ulangi giliran itu sekali ke Groq `openai/gpt-oss-120b`.
- [ ] Saat jatuh ke Groq, potong riwayat ke 3 pesan, RAG ke top-2, dan putaran tool ke 2, supaya satu giliran muat di batas 8K TPM.
- [ ] Untuk M1, semua putaran memakai `LLM_MODEL_REC`.
- [ ] Tambahkan variabel env ke `backend/.env` dan `.env.example` (nilai kosong): `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `LLM_MODEL_LIGHT`, `LLM_MODEL_REC`, `LLM_MODEL_GROQ`, `LLM_MODEL_OPENROUTER`.
- [ ] Kembalikan `provider`, `model`, `latencyMs`, `tokensIn`, dan `tokensOut` dari setiap panggilan untuk log.

Setelah demo (M6):

- [ ] Tambahkan OpenRouter (`https://openrouter.ai/api/v1/`) sebagai penyedia ketiga, dengan model `:free` yang mendukung tool calling.
- [ ] Circuit breaker: penyedia yang gagal dilewati selama 60 detik.
- [ ] Pemilihan model: putaran pertama memakai Flash-Lite; bila memanggil tool kendaraan, putaran berikutnya memakai Flash.
- [ ] Penghitung kuota harian per model; bila Flash melewati 80% batas di AI Studio, semua putaran dialihkan ke Flash-Lite.

## Berkas

| Berkas | Status |
| --- | --- |
| `backend/src/chat/providers/llmClient.ts` | Baru |
| `backend/src/chat/providers/router.ts` | Baru |
| `backend/.env.example` | Diubah: variabel LLM |

## Bergantung pada

- API key Gemini dan Groq milik tim.

## Selesai bila

- [ ] Dengan `GEMINI_API_KEY` dikosongkan, jawaban tetap datang dan event `done` menunjukkan `provider: "groq"`.
- [ ] API key tidak muncul di log maupun respons.
- [ ] (M6) Penyedia yang baru gagal tidak dicoba lagi selama 60 detik.

## Cara menguji

Jalankan skenario demo 2 dua kali: sekali normal, sekali dengan `GEMINI_API_KEY` diisi nilai salah. Bandingkan `provider` di event `done`.