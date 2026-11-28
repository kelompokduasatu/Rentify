import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import CatalogRetry from "@/components/CatalogRetry";
import VehiclePhoto from "@/components/VehiclePhoto";
import { vehiclePhotoUrl } from "@/lib/vehicle-photo-url";
import { listVehicles, rupiah, vehicleFilters, vehicleSpecs, type QueryParams } from "@/lib/vehicle-catalog";

export const metadata: Metadata = { title: "Jelajahi kendaraan | Rentify" };

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm";
const control = "min-h-11 w-full rounded-lg border border-[#84928D] bg-white px-3 text-base text-[#172525] focus-visible:outline-2 focus-visible:outline-[#0F5B5B]";
const label = "flex flex-col gap-1.5 text-sm font-medium";
const resetLink = "inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline";

async function VehicleResults({ query }: { query: string }) {
  let vehicles;
  try {
    vehicles = await listVehicles(query);
  } catch (error) {
    const invalid = error instanceof RangeError;
    return (
      <div className={panel} role="alert">
        <h2 className="text-lg font-semibold">{invalid ? "Filter belum valid" : "Katalog belum bisa dimuat"}</h2>
        <p className="mt-1 text-sm text-[#465454]">
          {invalid ? error.message : "Terjadi gangguan saat mengambil daftar kendaraan."}
        </p>
        {invalid ? <Link href="/vehicles" className={resetLink}>Reset filter</Link> : <CatalogRetry />}
      </div>
    );
  }

  if (vehicles.length === 0) return (
    <div className={panel} role="status">
      <h2 className="text-lg font-semibold">Tidak ada kendaraan yang cocok</h2>
      <p className="mt-1 text-sm text-[#465454]">Coba gunakan kata kunci lain atau perluas filter.</p>
      <Link href="/vehicles" className={resetLink}>Reset filter</Link>
    </div>
  );

  return (
    <>
      <h2 className="text-lg font-semibold">{vehicles.length} kendaraan</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {vehicles.map((vehicle) => (
          <li key={vehicle.id} className="min-w-0">
            <Link href={`/vehicles/${vehicle.id}${query ? `?${query}` : ""}`} prefetch={false}
              className="block h-full overflow-hidden rounded-2xl border border-[#EBEEEA] bg-white shadow-sm transition hover:border-[#0F5B5B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5B5B]">
              <VehiclePhoto src={vehiclePhotoUrl(vehicle.foto_url)} name={vehicle.merk_model} />
              <div className="space-y-2 p-4">
                <h3 className="break-words text-lg font-bold">{vehicle.merk_model}</h3>
                <p className="text-sm text-[#465454]">{vehicle.lokasi} · {vehicleSpecs(vehicle)}</p>
                <p className="text-sm text-[#465454]">
                  {vehicle.averageRating === null ? "Belum ada ulasan" : `★ ${vehicle.averageRating.toLocaleString("id-ID")} (${vehicle.reviewCount})`}
                </p>
                <p className="font-bold text-[#0F5B5B]">
                  {rupiah.format(vehicle.harga_per_hari)} <span className="text-sm font-normal text-[#465454]">/ hari</span>
                </p>
                {vehicle.status_ketersediaan !== "AVAILABLE" && (
                  <p className="text-sm font-medium text-[#80521B]">Sedang tidak tersedia</p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<QueryParams> }) {
  const filters = vehicleFilters(await searchParams);
  const query = filters.toString();
  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Jelajahi kendaraan</h1>
        <p className="mt-2 text-[#465454]">Cari kendaraan berdasarkan lokasi, jenis, dan anggaranmu.</p>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[17rem_1fr]">
          <Form action="/vehicles" key={query} className={`${panel} space-y-4`}>
            <h2 className="text-lg font-semibold">Pencarian dan filter</h2>
            <label className={label}>Cari kendaraan
              <input name="search" type="search" maxLength={100} defaultValue={filters.get("search") ?? ""} className={control} />
            </label>
            <label className={label}>Kota
              <input name="city" maxLength={100} defaultValue={filters.get("city") ?? ""} className={control} />
            </label>
            <details open={["kategori", "transmisi", "minPrice", "maxPrice", "minCapacity"].some((key) => filters.has(key)) || filters.get("availableOnly") === "false"}>
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#84928D] px-3 text-sm font-semibold text-[#0F5B5B] focus-visible:outline-2">
                Filter lanjutan <span aria-hidden="true">▾</span>
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-1">
                <label className={label}>Jenis
                  <select name="kategori" className={control} defaultValue={filters.get("kategori") ?? ""}>
                    <option value="">Semua jenis</option>
                    <option value="MOBIL">Mobil</option>
                    <option value="MOTOR">Motor</option>
                  </select>
                </label>
                <label className={label}>Transmisi
                  <select name="transmisi" className={control} defaultValue={filters.get("transmisi") ?? ""}>
                    <option value="">Semua transmisi</option>
                    <option value="AUTOMATIC">Otomatis</option>
                    <option value="MANUAL">Manual</option>
                  </select>
                </label>
                <label className={label}>Harga min. (Rp)
                  <input name="minPrice" type="number" min={0} max={100000000} defaultValue={filters.get("minPrice") ?? ""} className={control} />
                </label>
                <label className={label}>Harga maks. (Rp)
                  <input name="maxPrice" type="number" min={0} max={100000000} defaultValue={filters.get("maxPrice") ?? ""} className={control} />
                </label>
                <label className={label}>Jumlah kursi min.
                  <input name="minCapacity" type="number" min={1} max={50} defaultValue={filters.get("minCapacity") ?? ""} className={control} />
                </label>
                <label className={label}>Ketersediaan
                  <select name="availableOnly" className={control} defaultValue={filters.get("availableOnly") ?? "true"}>
                    <option value="true">Hanya tersedia</option>
                    <option value="false">Semua kendaraan</option>
                  </select>
                </label>
              </div>
            </details>
            <label className={label}>Urutkan
              <select name="sortBy" className={control} defaultValue={filters.get("sortBy") ?? "newest"}>
                <option value="newest">Terbaru</option>
                <option value="price_asc">Harga terendah</option>
                <option value="price_desc">Harga tertinggi</option>
                <option value="rating_desc">Rating tertinggi</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <button type="submit" className="min-h-11 rounded-lg bg-[#0F5B5B] px-4 font-semibold text-white hover:bg-[#094444]">
                Terapkan
              </button>
              <Link href="/vehicles" className={resetLink}>Reset</Link>
            </div>
          </Form>
          <section aria-label="Hasil pencarian" className="min-w-0" id="hasil">
            <Suspense key={query} fallback={<p role="status" className={panel}>Memuat kendaraan…</p>}>
              <VehicleResults query={query} />
            </Suspense>
          </section>
        </div>
      </main>
    </div>
  );
}
