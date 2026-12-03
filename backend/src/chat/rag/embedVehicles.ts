import "dotenv/config";
import { prisma } from "../../lib/prisma";
import { isEmbeddingConfigured } from "./embed";
import { refreshVehicleEmbeddings } from "./vehicleEmbeddings";

/**
 * `npm run embed:vehicles`: mengisi embedding deskripsi kendaraan yang belum
 * ada atau yang isinya berubah, untuk skor semantik rekomendasi.
 */
async function main() {
  if (!isEmbeddingConfigured()) {
    console.warn("GEMINI_API_KEY kosong: embedding kendaraan dilewati.");
    return;
  }
  const count = await refreshVehicleEmbeddings();
  console.log(`Embedding kendaraan selesai: ${count} kendaraan diperbarui.`);
}

main()
  .catch((error) => {
    console.error("Embedding kendaraan gagal:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
