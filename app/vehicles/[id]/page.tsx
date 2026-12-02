import Link from "next/link";
import { notFound } from "next/navigation";
import { rupiah } from "@/lib/format";
import VehicleBookingForm from "@/components/VehicleBookingForm";
import Navbar from "@/components/Navbar";
import CatalogRetry from "@/components/CatalogRetry";
import VehiclePhoto from "@/components/VehiclePhoto";
import UserAvatar from "@/components/UserAvatar";
import { getVehicle, photoUrl, vehicleFilters, vehicleSpecs, type QueryParams } from "@/lib/vehicle-catalog";

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";
const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });

export default async function VehiclePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<QueryParams>;
}) {
  const [{ id }, filters] = await Promise.all([params, searchParams]);
  const query = vehicleFilters(filters).toString();
  const backHref = query ? `/vehicles?${query}` : "/vehicles";
  const vehicle = await getVehicle(id).catch(() => undefined);
  if (vehicle === null) notFound();

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <Link href={backHref} className="inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline">
          ← Kembali ke katalog
        </Link>
        {vehicle ? (
          <>
            <header className="mb-6 mt-2">
              <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{vehicle.merk_model}</h1>
              <p className="mt-2 text-[#465454]">{vehicle.lokasi} · {vehicleSpecs(vehicle)}</p>
            </header>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="overflow-hidden rounded-2xl border border-[#EBEEEA] shadow-sm">
                <VehiclePhoto src={photoUrl(vehicle.foto_url)} name={vehicle.merk_model} eager />
              </div>
              <aside aria-label="Tarif dan ketersediaan" className={panel}>
                <h2 className="text-lg font-semibold">Tarif sewa</h2>
                <p className="mt-2 text-2xl font-bold text-[#0F5B5B]">
                  {rupiah.format(vehicle.harga_per_hari)} <span className="text-sm font-normal text-[#465454]">/ hari</span>
                </p>
                <p className={`mt-4 text-sm font-semibold ${vehicle.status_ketersediaan === "AVAILABLE" ? "text-[#2D624C]" : "text-[#80521B]"}`}>
                  {vehicle.status_ketersediaan === "AVAILABLE" ? "Terdaftar sebagai tersedia" : "Sedang tidak tersedia"}
                </p>
                {vehicle.bookedDates.length > 0 && (
                  <div className="mt-4 border-t border-[#EBEEEA] pt-4">
                    <h3 className="text-sm font-semibold">Jadwal yang sudah terisi</h3>
                    <ul className="mt-2 space-y-1 text-sm text-[#465454]">
                      {vehicle.bookedDates.map((range, index) => (
                        <li key={`${range.tanggal_mulai}-${range.tanggal_selesai}-${index}`}>
                          {date.formatRange(new Date(range.tanggal_mulai), new Date(range.tanggal_selesai))}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {vehicle.status_ketersediaan === "AVAILABLE" && (
                  <VehicleBookingForm vehicleId={vehicle.id} hostId={vehicle.host_id}
                    dailyPrice={vehicle.harga_per_hari} occupied={vehicle.bookedDates} catalogQuery={query}
                    initialStart={typeof filters.mulai === "string" ? filters.mulai : ""}
                    initialEnd={typeof filters.selesai === "string" ? filters.selesai : ""}
                    today={new Date().toISOString().slice(0, 10)} />
                )}
              </aside>
              <section className={panel}>
                <h2 className="text-xl font-semibold">Tentang kendaraan</h2>
                <p className="mt-2 whitespace-pre-line break-words text-[#465454]">
                  {vehicle.deskripsi?.trim() || "Pemilik belum menambahkan deskripsi."}
                </p>
                <h3 className="mt-5 font-semibold">Pemilik kendaraan</h3>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-4">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      src={vehicle.host.image}
                      name={vehicle.host.name}
                      sizeClass="size-12 text-base"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/users/${vehicle.host.id ?? vehicle.host_id}`}
                          className="font-semibold text-[#172525] hover:text-[#0F5B5B] hover:underline"
                        >
                          {vehicle.host.name || "Nama pemilik belum tersedia"}
                        </Link>
                        {vehicle.host.verificationStatus === "VERIFIED" && (
                          <span className="rounded-full bg-[#EBF4EE] px-2.5 py-0.5 text-xs font-semibold text-[#2D624C]">
                            Terverifikasi
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#465454]">
                        {vehicle.host.averageRating != null
                          ? `★ ${vehicle.host.averageRating.toLocaleString("id-ID")} (${vehicle.host.reviewCount ?? 0} ulasan)`
                          : "Belum ada ulasan"}
                        {typeof vehicle.host.totalVehicles === "number"
                          ? ` · ${vehicle.host.totalVehicles} kendaraan tersedia`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/users/${vehicle.host.id ?? vehicle.host_id}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0F5B5B] hover:underline"
                  >
                    Lihat profil pemilik →
                  </Link>
                </div>
              </section>
              <section className={`${panel} lg:col-span-2`}>
                <h2 className="text-xl font-semibold">Ulasan penyewa ({vehicle.reviewCount})</h2>
                {vehicle.averageRating !== null && (
                  <p className="mt-2 text-sm font-semibold text-[#80521B]">★ {vehicle.averageRating.toLocaleString("id-ID")} dari 5</p>
                )}
                {vehicle.reviews.length ? (
                  <ul className="mt-3 divide-y divide-[#EBEEEA]">
                    {vehicle.reviews.map((review) => (
                      <li key={review.id} className="py-3">
                        <p className="text-sm font-semibold">
                          {review.reviewer.id ? (
                            <Link
                              href={`/users/${review.reviewer.id}`}
                              className="text-[#172525] hover:text-[#0F5B5B] hover:underline"
                            >
                              {review.reviewer.name || "Penyewa"}
                            </Link>
                          ) : (
                            review.reviewer.name || "Penyewa"
                          )}{" "}
                          · {review.rating}/5
                        </p>
                        <p className="mt-1 text-xs text-[#465454]">{date.format(new Date(review.createdAt))}</p>
                        <p className="mt-2 break-words text-sm text-[#465454]">{review.testimoni}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-[#465454]">Belum ada ulasan untuk kendaraan ini.</p>}
              </section>
            </div>
          </>
        ) : (
          <div className={`${panel} mt-4`} role="alert">
            <h1 className="text-xl font-semibold">Detail kendaraan belum bisa dimuat</h1>
            <p className="mt-2 text-sm text-[#465454]">Terjadi gangguan saat mengambil data kendaraan.</p>
            <CatalogRetry />
          </div>
        )}
      </main>
    </div>
  );
}
