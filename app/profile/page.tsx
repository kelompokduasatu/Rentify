"use client";

import React, { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import ReviewList from "@/components/ReviewList";
import UserAvatar from "@/components/UserAvatar";
import VehiclePhoto from "@/components/VehiclePhoto";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { bookingLabels, loginHref, type BookingStatus } from "@/lib/bookings";
import { rentalDate, rupiah } from "@/lib/format";
import { canManageFleet } from "@/lib/session";
import {
  getMyProfile,
  roleLabels,
  updateMyProfile,
  UserApiError,
  verificationLabels,
  verificationTones,
  type PrivateProfileData,
} from "@/lib/users";
import { vehiclePhotoUrl } from "@/lib/vehicle-photo-url";

type ProfileState =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: PrivateProfileData };

type ActiveTab = "bookings" | "host" | "reviews";
type HistoryFilter = "all" | "active" | "completed" | "cancelled";

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";
const statusTones: Record<BookingStatus, string> = {
  PENDING: "bg-[#FCF2DF] text-[#80521B]",
  CONFIRMED: "bg-[#E8F2EF] text-[#0F5B5B]",
  ONGOING: "bg-[#E8F2EF] text-[#0F5B5B]",
  COMPLETED: "bg-[#EBF4EE] text-[#2D624C]",
  CANCELLED: "bg-[#FBEDEA] text-[#A33D36]",
};

const historyFilters: Record<HistoryFilter, string> = {
  all: "Semua",
  active: "Aktif",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export default function ProfilePage() {
  const [state, setState] = useState<ProfileState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>("bookings");
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");

  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [imageInput, setImageInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    const controller = new AbortController();

    getMyProfile(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ kind: "ready", data });
        setNameInput(data.profile.name ?? "");
        setPhoneInput(data.profile.phone ?? "");
        setImageInput(data.profile.image ?? "");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof UserApiError && error.status === 401) {
          setState({ kind: "login" });
        } else {
          setState({
            kind: "error",
            message:
              error instanceof UserApiError
                ? error.message
                : "Profil pengguna belum bisa dimuat.",
          });
        }
      });

    return () => controller.abort();
  }, [attempt]);

  function openEdit() {
    if (state.kind !== "ready") return;
    setNameInput(state.data.profile.name ?? "");
    setPhoneInput(state.data.profile.phone ?? "");
    setImageInput(state.data.profile.image ?? "");
    setSaveError("");
    setSaveSuccess("");
    setFieldErrors({});
    setEditing(true);
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind !== "ready" || saving) return;

    const trimmedName = nameInput.trim();
    const trimmedPhone = phoneInput.trim();
    const trimmedImage = imageInput.trim();

    const nextFieldErrors: Record<string, string> = {};
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      nextFieldErrors.name = "Nama harus 2–100 karakter.";
    }
    if (trimmedPhone.length > 0 && (trimmedPhone.length < 8 || trimmedPhone.length > 20)) {
      nextFieldErrors.phone = "Nomor telepon harus 8–20 karakter.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setSaveError("Periksa kembali isian profil Anda.");
      return;
    }

    setSaving(true);
    setSaveError("");
    setSaveSuccess("");
    setFieldErrors({});

    try {
      const updated = await updateMyProfile({
        name: trimmedName,
        phone: trimmedPhone.length > 0 ? trimmedPhone : null,
        image: trimmedImage.length > 0 ? trimmedImage : null,
      });

      setState({
        kind: "ready",
        data: {
          ...state.data,
          profile: {
            ...state.data.profile,
            name: updated.name,
            phone: updated.phone,
            image: updated.image,
            updatedAt: updated.updatedAt,
          },
        },
      });
      setSaveSuccess("Profil berhasil diperbarui.");
      setEditing(false);
    } catch (error) {
      if (error instanceof UserApiError && error.status === 401) {
        setState({ kind: "login" });
        return;
      }
      if (error instanceof UserApiError) {
        setSaveError(error.message);
        if (error.fieldErrors) {
          setFieldErrors({
            name: error.fieldErrors.name?.[0],
            phone: error.fieldErrors.phone?.[0],
            image: error.fieldErrors.image?.[0],
          });
        }
      } else {
        setSaveError("Terjadi gangguan saat menyimpan profil. Coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  }

  const readyData = state.kind === "ready" ? state.data : null;
  const showHostSection = readyData
    ? readyData.profile.role === "HOST" ||
      readyData.profile.role === "ADMIN" ||
      readyData.fleet.length > 0 ||
      readyData.incomingBookings.length > 0
    : false;

  const filteredBookings = readyData
    ? readyData.bookingsAsGuest.filter(({ status_booking }) => {
        if (historyFilter === "completed") return status_booking === "COMPLETED";
        if (historyFilter === "cancelled") return status_booking === "CANCELLED";
        if (historyFilter === "active") {
          return status_booking !== "COMPLETED" && status_booking !== "CANCELLED";
        }
        return true;
      })
    : [];

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525] flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5B5B]">
            AKUN &amp; AKTIVITAS
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Profil Pengguna</h1>
        </div>

        {state.kind === "loading" ? (
          <div role="status" aria-live="polite" className={panel}>
            <p className="text-sm text-[#465454]">Memuat profil akun…</p>
          </div>
        ) : state.kind === "login" ? (
          <div className={`${panel} text-center`}>
            <h2 className="text-lg font-bold">Anda belum masuk</h2>
            <p className="mt-1 text-sm text-[#465454]">
              Silakan masuk terlebih dahulu untuk melihat profil, riwayat sewa, dan mengelola armada.
            </p>
            <div className="mt-5 flex justify-center">
              <Link
                href={loginHref("/profile")}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#0F5B5B] px-5 text-sm font-semibold text-white hover:bg-[#094444]"
              >
                Ke halaman masuk
              </Link>
            </div>
          </div>
        ) : state.kind === "error" ? (
          <div className={panel} role="alert">
            <h2 className="text-lg font-semibold">Profil belum bisa dimuat</h2>
            <p className="mt-1 text-sm text-[#A33D36]">{state.message}</p>
            <div className="mt-4">
              <Button
                type="button"
                size="small"
                onClick={() => {
                  setState({ kind: "loading" });
                  setAttempt((v) => v + 1);
                }}
              >
                Coba lagi
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Ringkasan Identitas & Aksi Profil */}
            <section className={panel} aria-label="Informasi profil akun">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <UserAvatar
                    src={state.data.profile.image}
                    name={state.data.profile.name}
                    sizeClass="size-16 text-xl sm:size-20 sm:text-2xl"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-words text-xl font-bold sm:text-2xl">
                        {state.data.profile.name ?? "Pengguna Rentify"}
                      </h2>
                      <span className="rounded-full bg-[#F7F6F2] px-3 py-0.5 text-xs font-semibold text-[#172525]">
                        {roleLabels[state.data.profile.role]}
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold ${verificationTones[state.data.profile.verificationStatus]}`}
                      >
                        {verificationLabels[state.data.profile.verificationStatus]}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-sm text-[#465454]">
                      {state.data.profile.email}
                    </p>
                    <p className="mt-0.5 text-sm text-[#465454]">
                      {state.data.profile.phone
                        ? `Telepon: ${state.data.profile.phone}`
                        : "Nomor telepon belum diisi"}
                    </p>
                    <p className="mt-1 text-xs text-[#465454]">
                      Bergabung sejak{" "}
                      {rentalDate.format(new Date(state.data.profile.createdAt))} ·{" "}
                      {state.data.profile.reputation.averageRating !== null
                        ? `★ ${state.data.profile.reputation.averageRating.toLocaleString("id-ID")} (${state.data.profile.reputation.reviewCount} ulasan)`
                        : "Belum ada ulasan"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/users/${state.data.profile.id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#0F5B5B] px-4 text-sm font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF]"
                  >
                    Lihat profil publik
                  </Link>
                  {!editing && (
                    <Button type="button" size="small" onClick={openEdit}>
                      Edit profil
                    </Button>
                  )}
                </div>
              </div>

              {saveSuccess && (
                <p
                  role="status"
                  className="mt-4 rounded-lg bg-[#EBF4EE] p-3 text-sm font-medium text-[#2D624C]"
                >
                  {saveSuccess}
                </p>
              )}

              {editing && (
                <form
                  onSubmit={handleSaveProfile}
                  className="mt-6 space-y-4 border-t border-[#EBEEEA] pt-5"
                  aria-busy={saving}
                >
                  <h3 className="text-base font-bold">Perbarui informasi profil</h3>
                  {saveError && (
                    <p role="alert" className="rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">
                      {saveError}
                    </p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Nama lengkap"
                      value={nameInput}
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, name: undefined }));
                      }}
                      error={fieldErrors.name}
                      required
                      minLength={2}
                      maxLength={100}
                      disabled={saving}
                    />
                    <Input
                      label="Nomor telepon"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                      }}
                      error={fieldErrors.phone}
                      placeholder="Contoh: 081234567890"
                      helperText="Kosongkan jika ingin menghapus nomor telepon."
                      disabled={saving}
                    />
                  </div>
                  <Input
                    label="URL foto profil (opsional)"
                    value={imageInput}
                    onChange={(e) => {
                      setImageInput(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, image: undefined }));
                    }}
                    error={fieldErrors.image}
                    placeholder="https://... atau /images/..."
                    helperText="Kosongkan untuk menggunakan avatar inisial bawaan."
                    disabled={saving}
                  />
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button type="submit" size="small" isLoading={saving}>
                      Simpan perubahan
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="small"
                      disabled={saving}
                      onClick={() => {
                        setEditing(false);
                        setSaveError("");
                      }}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              )}

              {/* Ringkasan Statistik */}
              <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-[#EBEEEA] pt-5 sm:grid-cols-4">
                <div className="rounded-xl bg-[#F7F6F2] p-3.5">
                  <dt className="text-xs text-[#465454]">Sewa sebagai penyewa</dt>
                  <dd className="mt-1 text-lg font-bold">
                    {state.data.profile.stats.totalBookingsAsGuest}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-3.5">
                  <dt className="text-xs text-[#465454]">Armada terdaftar</dt>
                  <dd className="mt-1 text-lg font-bold">
                    {state.data.profile.stats.totalFleetVehicles}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-3.5">
                  <dt className="text-xs text-[#465454]">Pesanan masuk</dt>
                  <dd className="mt-1 text-lg font-bold">
                    {state.data.profile.stats.totalIncomingBookings}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-3.5">
                  <dt className="text-xs text-[#465454]">Ulasan diterima</dt>
                  <dd className="mt-1 text-lg font-bold">
                    {state.data.profile.stats.reviewsReceivedCount}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Panel Manajemen Armada Host */}
            {(state.data.profile.role === "HOST" || state.data.profile.role === "ADMIN") && (
              <section className={`${panel} flex flex-col justify-between gap-4 sm:flex-row sm:items-center`}>
                <div>
                  <h2 className="text-lg font-bold">Manajemen Armada Host</h2>
                  <p className="mt-1 text-sm text-[#465454]">
                    {canManageFleet(state.data.profile)
                      ? "Kelola pesanan masuk, daftarkan kendaraan baru, atau perbarui tarif armada."
                      : "Akun host Anda perlu berstatus VERIFIED untuk menambah atau mengelola armada."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/host/dashboard"
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#EBEEEA] px-4 text-sm font-semibold text-[#172525] hover:bg-[#F7F6F2]"
                  >
                    Dashboard Host
                  </Link>
                  <Link
                    href="/host/vehicles"
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#0F5B5B] px-4 text-sm font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF]"
                  >
                    Lihat Armada Saya
                  </Link>
                  {canManageFleet(state.data.profile) && (
                    <Link
                      href="/host/vehicles/new"
                      className="inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-4 text-sm font-semibold text-white hover:bg-[#094444]"
                    >
                      + Unggah Kendaraan
                    </Link>
                  )}
                </div>
              </section>
            )}

            {/* Navigasi Tab Aktivitas */}
            <div
              role="tablist"
              aria-label="Aktivitas akun"
              className="flex flex-wrap gap-2"
            >
              <Button
                type="button"
                role="tab"
                aria-selected={activeTab === "bookings"}
                size="small"
                variant={activeTab === "bookings" ? "primary" : "outline"}
                onClick={() => setActiveTab("bookings")}
              >
                Riwayat sewa ({state.data.bookingsAsGuest.length})
              </Button>
              {showHostSection && (
                <Button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "host"}
                  size="small"
                  variant={activeTab === "host" ? "primary" : "outline"}
                  onClick={() => setActiveTab("host")}
                >
                  Armada &amp; pesanan masuk ({state.data.fleet.length})
                </Button>
              )}
              <Button
                type="button"
                role="tab"
                aria-selected={activeTab === "reviews"}
                size="small"
                variant={activeTab === "reviews" ? "primary" : "outline"}
                onClick={() => setActiveTab("reviews")}
              >
                Ulasan ({state.data.reviewsReceived.length + state.data.reviewsGiven.length})
              </Button>
            </div>

            {/* Tab 1: Riwayat Sewa sebagai Penyewa */}
            {activeTab === "bookings" && (
              <section className={panel} role="tabpanel" aria-label="Riwayat sewa saya">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-bold">Riwayat sewa saya</h2>
                  {state.data.bookingsAsGuest.length > 0 && (
                    <div role="group" aria-label="Filter riwayat sewa" className="flex flex-wrap gap-2">
                      {(Object.keys(historyFilters) as HistoryFilter[]).map((key) => (
                        <Button
                          key={key}
                          type="button"
                          size="small"
                          variant={historyFilter === key ? "primary" : "outline"}
                          aria-pressed={historyFilter === key}
                          onClick={() => setHistoryFilter(key)}
                        >
                          {historyFilters[key]}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                {state.data.bookingsAsGuest.length === 0 ? (
                  <div className="mt-4">
                    <p className="text-sm text-[#465454]">
                      Anda belum memiliki riwayat pemesanan kendaraan.
                    </p>
                    <Link
                      href="/vehicles"
                      className="mt-2 inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline"
                    >
                      Jelajahi kendaraan →
                    </Link>
                  </div>
                ) : filteredBookings.length === 0 ? (
                  <p className="mt-4 text-sm text-[#465454]">
                    Tidak ada pemesanan pada filter ini.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-4">
                    {filteredBookings.map((booking) => (
                      <li
                        key={booking.id}
                        className="rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <Link
                              href={`/vehicles/${booking.vehicle.id}`}
                              className="text-base font-bold text-[#172525] hover:text-[#0F5B5B] hover:underline"
                            >
                              {booking.vehicle.merk_model}
                            </Link>
                            <p className="mt-0.5 text-xs text-[#465454]">
                              #{booking.id} · {booking.vehicle.lokasi} ·{" "}
                              {rentalDate.formatRange(
                                new Date(booking.tanggal_mulai),
                                new Date(booking.tanggal_selesai)
                              )}{" "}
                              ({booking.durationDays} hari)
                            </p>
                            {booking.vehicle.host && (
                              <p className="mt-1 text-xs text-[#465454]">
                                Pemilik:{" "}
                                <Link
                                  href={`/users/${booking.vehicle.host.id}`}
                                  className="font-semibold text-[#0F5B5B] hover:underline"
                                >
                                  {booking.vehicle.host.name || "Pemilik Kendaraan"}
                                </Link>
                              </p>
                            )}
                          </div>
                          <span
                            className={`rounded-lg px-3 py-1 text-xs font-semibold ${statusTones[booking.status_booking]}`}
                          >
                            {bookingLabels[booking.status_booking]}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBEEEA] pt-3">
                          <p className="font-bold text-[#0F5B5B]">
                            {rupiah.format(booking.totalHarga)}
                          </p>
                          <div className="flex flex-wrap items-center gap-3">
                            {booking.canReview && (
                              <Link
                                href={`/bookings/${booking.id}#ulasan`}
                                className="inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-3.5 text-xs font-semibold text-white hover:bg-[#094444]"
                              >
                                Beri ulasan
                              </Link>
                            )}
                            <Link
                              href={`/bookings/${booking.id}`}
                              className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0F5B5B] hover:underline"
                            >
                              Detail pesanan →
                            </Link>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Tab 2: Armada & Pesanan Masuk Host */}
            {activeTab === "host" && showHostSection && (
              <div className="space-y-6" role="tabpanel" aria-label="Armada dan pesanan masuk">
                <section className={panel}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-bold">
                      Armada kendaraan ({state.data.fleet.length})
                    </h2>
                    <Link
                      href="/host/vehicles"
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0F5B5B] hover:underline"
                    >
                      Kelola semua armada →
                    </Link>
                  </div>

                  {state.data.fleet.length === 0 ? (
                    <p className="mt-3 text-sm text-[#465454]">
                      Belum ada kendaraan yang terdaftar di armada Anda.
                    </p>
                  ) : (
                    <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                      {state.data.fleet.map((vehicle) => (
                        <li
                          key={vehicle.id}
                          className="overflow-hidden rounded-xl border border-[#EBEEEA] bg-white"
                        >
                          <VehiclePhoto
                            src={vehiclePhotoUrl(vehicle.foto_url)}
                            name={vehicle.merk_model}
                          />
                          <div className="space-y-1.5 p-4">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-bold">{vehicle.merk_model}</h3>
                              <span className="rounded-md bg-[#E8F2EF] px-2 py-0.5 text-xs font-semibold text-[#0F5B5B]">
                                {vehicle.status_ketersediaan}
                              </span>
                            </div>
                            <p className="text-xs text-[#465454]">
                              {vehicle.lokasi} · {vehicle.totalBookings} pesanan ·{" "}
                              {vehicle.averageRating !== null
                                ? `★ ${vehicle.averageRating.toLocaleString("id-ID")} (${vehicle.reviewCount})`
                                : "Belum ada ulasan"}
                            </p>
                            <p className="font-bold text-[#0F5B5B]">
                              {rupiah.format(vehicle.harga_per_hari)} / hari
                            </p>
                            <div className="flex flex-wrap gap-3 pt-1">
                              <Link
                                href={`/host/vehicles/${vehicle.id}/edit`}
                                className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0F5B5B] hover:underline"
                              >
                                Edit kendaraan
                              </Link>
                              <Link
                                href={`/vehicles/${vehicle.id}`}
                                className="inline-flex min-h-11 items-center text-sm font-semibold text-[#465454] hover:underline"
                              >
                                Lihat di katalog
                              </Link>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className={panel}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-bold">
                      Pesanan masuk ({state.data.incomingBookings.length})
                    </h2>
                    <Link
                      href="/host/dashboard"
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0F5B5B] hover:underline"
                    >
                      Buka dashboard host →
                    </Link>
                  </div>

                  {state.data.incomingBookings.length === 0 ? (
                    <p className="mt-3 text-sm text-[#465454]">
                      Belum ada pesanan masuk untuk kendaraan Anda.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {state.data.incomingBookings.map((booking) => (
                        <li
                          key={booking.id}
                          className="rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-bold">{booking.vehicle.merk_model}</p>
                              <p className="mt-0.5 text-xs text-[#465454]">
                                #{booking.id} ·{" "}
                                {rentalDate.formatRange(
                                  new Date(booking.tanggal_mulai),
                                  new Date(booking.tanggal_selesai)
                                )}{" "}
                                ({booking.durationDays} hari)
                              </p>
                              {booking.guest && (
                                <p className="mt-1 text-xs text-[#465454]">
                                  Penyewa:{" "}
                                  <Link
                                    href={`/users/${booking.guest.id}`}
                                    className="font-semibold text-[#0F5B5B] hover:underline"
                                  >
                                    {booking.guest.name || "Penyewa"}
                                  </Link>
                                </p>
                              )}
                            </div>
                            <span
                              className={`rounded-lg px-3 py-1 text-xs font-semibold ${statusTones[booking.status_booking]}`}
                            >
                              {bookingLabels[booking.status_booking]}
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EBEEEA] pt-2.5">
                            <p className="font-bold text-[#0F5B5B]">
                              {rupiah.format(booking.totalHarga)}
                            </p>
                            <Link
                              href={`/host/dashboard/${booking.id}`}
                              className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0F5B5B] hover:underline"
                            >
                              Kelola pesanan →
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {/* Tab 3: Ulasan */}
            {activeTab === "reviews" && (
              <div className="grid gap-6 md:grid-cols-2" role="tabpanel" aria-label="Daftar ulasan">
                <section className={panel}>
                  <h2 className="mb-4 text-xl font-bold">
                    Ulasan diterima ({state.data.reviewsReceived.length})
                  </h2>
                  <ReviewList
                    reviews={state.data.reviewsReceived}
                    emptyMessage="Anda belum menerima ulasan dari pengguna lain."
                    mode="received"
                  />
                </section>

                <section className={panel}>
                  <h2 className="mb-4 text-xl font-bold">
                    Ulasan yang saya berikan ({state.data.reviewsGiven.length})
                  </h2>
                  <ReviewList
                    reviews={state.data.reviewsGiven}
                    emptyMessage="Anda belum menulis ulasan untuk perjalanan sebelumnya."
                    mode="given"
                  />
                </section>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
