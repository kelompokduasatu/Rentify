/**
 * Diimpor paling awal oleh runEval.ts: mengarahkan Prisma ke database evaluasi
 * sebelum Prisma Client dimuat. Import diproses berurutan, jadi modul ini
 * harus berada di atas semua import yang memuat src/lib/prisma.
 */
import "dotenv/config";

const evalDb = process.env.EVAL_DATABASE_URL?.trim();
if (!evalDb) {
  console.error(
    "EVAL_DATABASE_URL wajib diisi dengan database evaluasi terpisah (berisi data seed demo).\n" +
      "Jangan arahkan ke database tim atau produksi."
  );
  process.exit(1);
}

process.env.DATABASE_URL = evalDb;
process.env.DIRECT_URL = evalDb;
