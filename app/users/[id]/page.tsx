import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CatalogRetry from "@/components/CatalogRetry";
import Navbar from "@/components/Navbar";
import ReviewList from "@/components/ReviewList";
import UserAvatar from "@/components/UserAvatar";
import VehiclePhoto from "@/components/VehiclePhoto";
import { rentalDate, rupiah } from "@/lib/format";
import { getPublicProfile } from "@/lib/public-user";
import { roleLabels, verificationLabels, verificationTones } from "@/lib/users";
import { photoUrl, vehicleSpecs } from "@/lib/vehicle-catalog";

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const profile = await getPublicProfile(id).catch(() => null);
  const displayName = profile?.user.name?.trim();
  return {
    title: displayName ? `${displayName} | Profil Rentify` : "Profil Pengguna | Rentify",
  };
}

export default async function PublicUserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getPublicProfile(id).catch(() => undefined);
  if (data === null) notFound();

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/vehicles"
          className="inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline"
        >
          ← Kembali ke katalog
        </Link>

        {data ? (
          <div className="mt-4 space-y-6">
            {/* Header Profil Publik */}
            <section className={panel} aria-label="Ringkasan profil pengguna">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <UserAvatar
                    src={data.user.image}
                    name={data.user.name}
                    sizeClass="size-16 text-xl sm:size-20 sm:text-2xl"
                  />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5B5B]">
                      {roleLabels[data.user.role]}
                    </p>
                    <h1 className="mt-1 break-words text-2xl font-bold tracking-tight sm:text-3xl">
                      {data.user.name || "Pengguna Rentify"}
                    </h1>
                    <p className="mt-1 text-sm text-[#465454]">
                      Bergabung sejak {rentalDate.format(new Date(data.user.createdAt))}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${verificationTones[data.user.verificationStatus]}`}
                  >
                    {verificationLabels[data.user.verificationStatus]}
                  </span>
                </div>
              </div>

              <dl className="mt-6 grid gap-3 border-t border-[#EBEEEA] pt-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-[#F7F6F2] p-4">
                  <dt className="text-xs font-medium text-[#465454]">Reputasi</dt>
                  <dd className="mt-1 text-lg font-bold text-[#80521B]">
                    {data.user.reputation.averageRating !== null
                      ? `★ ${data.user.reputation.averageRating.toLocaleString("id-ID")} / 5`
                      : "Belum ada rating"}
                  </dd>
                  <dd className="text-xs text-[#465454]">
                    {data.user.reputation.reviewCount} ulasan diterima
                  </dd>
                </div>

                <div className="rounded-xl bg-[#F7F6F2] p-4">
                  <dt className="text-xs font-medium text-[#465454]">Kendaraan tersedia</dt>
                  <dd className="mt-1 text-lg font-bold text-[#0F5B5B]">
                    {data.user.stats.totalAvailableVehicles}
                  </dd>
                  <dd className="text-xs text-[#465454]">Unit aktif disewakan</dd>
                </div>

                <div className="rounded-xl bg-[#F7F6F2] p-4">
                  <dt className="text-xs font-medium text-[#465454]">Sewa selesai (Host)</dt>
                  <dd className="mt-1 text-lg font-bold text-[#172525]">
                    {data.user.stats.completedRentalsAsHost}
                  </dd>
                  <dd className="text-xs text-[#465454]">Perjalanan terselesaikan</dd>
                </div>

                <div className="rounded-xl bg-[#F7F6F2] p-4">
                  <dt className="text-xs font-medium text-[#465454]">Sewa selesai (Penyewa)</dt>
                  <dd className="mt-1 text-lg font-bold text-[#172525]">
                    {data.user.stats.completedRentalsAsGuest}
                  </dd>
                  <dd className="text-xs text-[#465454]">Perjalanan terselesaikan</dd>
                </div>
              </dl>
            </section>

            {/* Etalase Kendaraan Tersedia */}
            {(data.user.role === "HOST" || data.vehicles.length > 0) && (
              <section className={panel}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-bold">
                    Kendaraan tersedia ({data.vehicles.length})
                  </h2>
                </div>

                {data.vehicles.length === 0 ? (
                  <p className="mt-3 text-sm text-[#465454]">
                    Pemilik ini belum memiliki kendaraan yang sedang tersedia untuk disewa.
                  </p>
                ) : (
                  <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {data.vehicles.map((vehicle) => (
                      <li key={vehicle.id} className="min-w-0">
                        <Link
                          href={`/vehicles/${vehicle.id}`}
                          className="block h-full overflow-hidden rounded-2xl border border-[#EBEEEA] bg-white shadow-sm transition hover:border-[#0F5B5B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5B5B]"
                        >
                          <VehiclePhoto
                            src={photoUrl(vehicle.foto_url)}
                            name={vehicle.merk_model}
                          />
                          <div className="space-y-1.5 p-4">
                            <h3 className="break-words text-base font-bold">
                              {vehicle.merk_model}
                            </h3>
                            <p className="text-sm text-[#465454]">
                              {vehicle.lokasi} · {vehicleSpecs(vehicle)}
                            </p>
                            <p className="text-sm text-[#465454]">
                              {vehicle.averageRating === null
                                ? "Belum ada ulasan"
                                : `★ ${vehicle.averageRating.toLocaleString("id-ID")} (${vehicle.reviewCount})`}
                            </p>
                            <p className="font-bold text-[#0F5B5B]">
                              {rupiah.format(vehicle.harga_per_hari)}{" "}
                              <span className="text-sm font-normal text-[#465454]">/ hari</span>
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Riwayat Sewa Selesai */}
            {(data.rentalHistory.asHost.length > 0 ||
              data.rentalHistory.asGuest.length > 0) && (
              <section className={panel}>
                <h2 className="text-xl font-bold">Riwayat perjalanan selesai</h2>
                <div className="mt-4 grid gap-6 md:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-[#465454]">
                      Sebagai Pemilik ({data.rentalHistory.asHost.length})
                    </h3>
                    {data.rentalHistory.asHost.length === 0 ? (
                      <p className="mt-2 text-sm text-[#465454]">
                        Belum ada riwayat sewa sebagai pemilik.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-3">
                        {data.rentalHistory.asHost.map((item) => (
                          <li
                            key={`host-${item.id}`}
                            className="rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-3.5 text-sm"
                          >
                            <Link
                              href={`/vehicles/${item.vehicle.id}`}
                              className="font-semibold text-[#0F5B5B] hover:underline"
                            >
                              {item.vehicle.merk_model}
                            </Link>
                            <p className="mt-1 text-xs text-[#465454]">
                              {rentalDate.formatRange(
                                new Date(item.tanggal_mulai),
                                new Date(item.tanggal_selesai)
                              )}{" "}
                              · {item.durationDays} hari
                            </p>
                            {item.guest && (
                              <p className="mt-1 text-xs text-[#465454]">
                                Penyewa:{" "}
                                <Link
                                  href={`/users/${item.guest.id}`}
                                  className="font-medium text-[#172525] hover:underline"
                                >
                                  {item.guest.name || "Pengguna Rentify"}
                                </Link>
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-[#465454]">
                      Sebagai Penyewa ({data.rentalHistory.asGuest.length})
                    </h3>
                    {data.rentalHistory.asGuest.length === 0 ? (
                      <p className="mt-2 text-sm text-[#465454]">
                        Belum ada riwayat sewa sebagai penyewa.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-3">
                        {data.rentalHistory.asGuest.map((item) => (
                          <li
                            key={`guest-${item.id}`}
                            className="rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-3.5 text-sm"
                          >
                            <Link
                              href={`/vehicles/${item.vehicle.id}`}
                              className="font-semibold text-[#0F5B5B] hover:underline"
                            >
                              {item.vehicle.merk_model}
                            </Link>
                            <p className="mt-1 text-xs text-[#465454]">
                              {rentalDate.formatRange(
                                new Date(item.tanggal_mulai),
                                new Date(item.tanggal_selesai)
                              )}{" "}
                              · {item.durationDays} hari
                            </p>
                            {item.vehicle.host && (
                              <p className="mt-1 text-xs text-[#465454]">
                                Pemilik:{" "}
                                <Link
                                  href={`/users/${item.vehicle.host.id}`}
                                  className="font-medium text-[#172525] hover:underline"
                                >
                                  {item.vehicle.host.name || "Pemilik Kendaraan"}
                                </Link>
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Ulasan & Testimoni */}
            <section className={panel}>
              <h2 className="mb-4 text-xl font-bold">
                Ulasan &amp; Testimoni ({data.reviews.length})
              </h2>
              <ReviewList
                reviews={data.reviews}
                emptyMessage="Pengguna ini belum memiliki ulasan."
              />
            </section>
          </div>
        ) : (
          <div className={`${panel} mt-4`} role="alert">
            <h1 className="text-xl font-semibold">Profil pengguna belum bisa dimuat</h1>
            <p className="mt-2 text-sm text-[#465454]">
              Terjadi gangguan saat mengambil data profil publik pengguna.
            </p>
            <CatalogRetry />
          </div>
        )}
      </main>
    </div>
  );
}
