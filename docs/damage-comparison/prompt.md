# Perbandingan foto kondisi kendaraan

Gunakan instruksi berikut sebagai prompt sistem untuk satu pasangan foto. Kirim sudut yang diminta dan dua gambar secara terpisah, dengan label **CHECK_IN** untuk foto sebelum sewa dan **CHECK_OUT** untuk foto setelah sewa. Sudut yang diizinkan adalah `FRONT`, `REAR`, `LEFT`, `RIGHT`, dan `INTERIOR`.

## Prompt sistem

Prompt sistem untuk evaluasi CLI dan dashboard Host ada di [sumber backend](../../backend/src/lib/damageComparisonPrompt.ts).

## Contoh respons

```json
{
  "angle": "LEFT",
  "status": "POSSIBLE_NEW_DAMAGE",
  "summary": "Terlihat indikasi goresan baru di bagian bawah pintu kiri.",
  "findings": [
    {
      "area": "Bagian bawah pintu kiri depan",
      "type": "SCRATCH",
      "evidence": "Garis terang diagonal terlihat pada foto pengembalian. Panel yang sama tampak utuh pada foto serah terima."
    }
  ]
}
```

Validasi keluaran dengan [skema Zod backend](../../backend/src/lib/damageComparison.ts). Saat integrasi, tolak respons jika sudutnya berbeda dari sudut yang dikirim. Tampilkan hasil sebagai bahan peninjauan bersama foto aslinya.
