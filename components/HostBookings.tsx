"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Navbar from "@/components/Navbar";
import BookingConditionPhotos from "@/components/BookingConditionPhotos";
import BookingReview from "@/components/BookingReview";
import { Button } from "@/components/ui/Button";
import { BookingError, bookingErrorMessage, bookingLabels, conditionPhotoAngles, getBooking, listBookings, loginHref, updateBookingStatus, type Booking, type BookingStatus, type BookingStatusUpdate } from "@/lib/bookings";
import { actionsForHost, hostActions, hostDashboardHref } from "@/lib/host-bookings";
import { rentalDate, rupiah } from "@/lib/format";
import { canManageFleet, readSession } from "@/lib/session";
import { useBookingConditionPhotos } from "@/lib/use-booking-condition-photos";

type HostState =
  | { kind: "loading" | "login" | "forbidden" }
  | { kind: "error"; message: string }
  | { kind: "list"; bookings: Booking[] }
  | { kind: "detail"; booking: Booking; hostId: string };

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";
const textLink = "inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline";
const primaryLink = "inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-4 font-semibold text-white hover:bg-[#094444]";
const statusTones: Record<BookingStatus, string> = {
  PENDING: "bg-[#FCF2DF] text-[#80521B]",
  CONFIRMED: "bg-[#E8F2EF] text-[#0F5B5B]",
  ONGOING: "bg-[#E8F2EF] text-[#0F5B5B]",
  COMPLETED: "bg-[#EBF4EE] text-[#2D624C]",
  CANCELLED: "bg-[#FBEDEA] text-[#A33D36]",
};

function StatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`inline-block rounded-lg px-3 py-1 text-sm font-semibold ${statusTones[status]}`}>{bookingLabels[status]}</span>;
}

function dateRange(booking: Booking) {
  return rentalDate.formatRange(new Date(booking.tanggal_mulai), new Date(booking.tanggal_selesai));
}

function HostList({ bookings, filter }: { bookings: Booking[]; filter?: BookingStatus }) {
  const visible = filter ? bookings.filter((item) => item.status_booking === filter) : bookings;
  const metrics = [
    { label: "Menunggu pembayaran", status: "PENDING" },
    { label: "Terkonfirmasi", status: "CONFIRMED" },
    { label: "Sedang berlangsung", status: "ONGOING" },
  ] as const;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Dashboard Host</h1>
          <p className="mt-2 text-[#465454]">Pantau dan kelola pesanan untuk kendaraanmu.</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/host/vehicles" className={textLink}>Lihat armada</Link>
          <Link href="/host/vehicles/new" className={primaryLink}>Daftarkan kendaraan</Link>
        </div>
      </div>
      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        {metrics.map(({ label, status }) => (
          <div key={status} className={panel}>
            <dt className="text-sm font-medium text-[#465454]">{label}</dt>
            <dd className="mt-2 text-2xl font-bold text-[#0F5B5B]">{bookings.filter((booking) => booking.status_booking === status).length}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-8">
        <h2 className="text-xl font-bold">Pesanan masuk</h2>
        <nav aria-label="Filter status pesanan" className="mt-3 flex flex-wrap gap-2">
          {[undefined, ...Object.keys(bookingLabels) as BookingStatus[]].map((status) => (
            <Link key={status ?? "all"} href={hostDashboardHref(undefined, status)}
              prefetch={false}
              aria-current={filter === status ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg border border-[#84928D] px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#0F5B5B] ${filter === status ? "bg-[#0F5B5B] text-white" : "bg-white text-[#0F5B5B] hover:bg-[#E8F2EF]"}`}>
              {status ? bookingLabels[status] : "Semua"}
            </Link>
          ))}
        </nav>
        {visible.length ? (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {visible.map((booking) => (
              <li key={booking.id} className={panel}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold">{booking.vehicle.merk_model}</h3>
                    <p className="mt-1 text-sm text-[#465454]">#{booking.id} · {booking.guest?.name || "Penyewa"}</p>
                  </div>
                  <StatusBadge status={booking.status_booking} />
                </div>
                <p className="mt-3 text-sm text-[#465454]">{dateRange(booking)} · {booking.durationDays} hari</p>
                <p className="mt-2 font-semibold">{rupiah.format(booking.totalHarga)}</p>
                <Link href={hostDashboardHref(booking.id, filter)} className={textLink} aria-label={`Lihat detail pesanan #${booking.id}`}>
                  Lihat detail
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className={`${panel} mt-4 text-[#465454]`}>
            {filter ? "Tidak ada pesanan dengan status ini." : "Belum ada pesanan masuk untuk kendaraanmu."}
          </p>
        )}
      </section>
    </>
  );
}

export default function HostBookings({ id, filter }: { id?: number; filter?: BookingStatus }) {
  const [state, setState] = useState<HostState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<BookingStatusUpdate>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const changing = useRef(false);
  const detail = state.kind === "detail" ? state.booking : undefined;
  const condition = useBookingConditionPhotos(detail?.id, detail?.status_booking);
  const photoStage = detail?.status_booking === "CONFIRMED" ? "CHECK_IN"
    : detail?.status_booking === "ONGOING" ? "CHECK_OUT" : undefined;
  const photoStageLabel = photoStage === "CHECK_IN" ? "serah terima" : "pengembalian";
  const photoCount = condition.photoList?.photos.filter((photo) => photo.tipe_laporan === photoStage).length;
  const confirmingPhotoStage = selected === "ONGOING" || selected === "COMPLETED";
  const checkingPhotos = photoCount === undefined && !condition.loadError;
  const photosIncomplete = photoCount !== undefined && photoCount < conditionPhotoAngles.length;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const session = await readSession(controller.signal);
        if (controller.signal.aborted) return;
        if (!session || !canManageFleet(session)) {
          setState({ kind: session ? "forbidden" : "login" });
          return;
        }
        if (id === undefined) {
          const bookings = await listBookings(controller.signal, "host");
          if (!controller.signal.aborted) setState({ kind: "list", bookings });
        } else {
          const booking = await getBooking(id, controller.signal);
          if (!controller.signal.aborted) setState(booking.vehicle.host_id === session.id
            ? { kind: "detail", booking, hostId: session.id }
            : { kind: "forbidden" });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof BookingError && [401, 403].includes(error.status)) {
          setState({ kind: error.status === 401 ? "login" : "forbidden" });
        } else {
          setState({ kind: "error", message: bookingErrorMessage(error, "Data pesanan tidak dapat dimuat. Coba lagi.") });
        }
      }
    })();
    return () => controller.abort();
  }, [id, attempt]);

  function retry() {
    setSelected(undefined);
    setError("");
    setNotice("");
    setNeedsRefresh(false);
    setState({ kind: "loading" });
    setAttempt((value) => value + 1);
  }

  async function changeStatus() {
    if (state.kind !== "detail" || !selected || changing.current || needsRefresh || condition.saving ||
        (confirmingPhotoStage && checkingPhotos)) return;
    const { booking, hostId } = state;
    changing.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const session = await readSession();
      if (!session || !canManageFleet(session) || session.id !== hostId) {
        setState({ kind: session ? "forbidden" : "login" });
        return;
      }
      const latest = await getBooking(booking.id);
      if (latest.vehicle.host_id !== hostId) {
        setState({ kind: "forbidden" });
        return;
      }
      if (latest.status_booking !== booking.status_booking ||
          latest.payment?.status_pembayaran !== booking.payment?.status_pembayaran ||
          !actionsForHost(latest.status_booking).includes(selected)) {
        setState({ kind: "detail", booking: latest, hostId });
        setError("Status pesanan sudah berubah. Tinjau ulang sebelum melanjutkan.");
        return;
      }

      const updated = await updateBookingStatus(booking.id, selected);
      setState({ kind: "detail", booking: { ...latest, ...updated }, hostId });
      setNotice("Status pesanan berhasil diperbarui.");
    } catch (error) {
      if (error instanceof BookingError && [401, 403].includes(error.status)) {
        setState({ kind: error.status === 401 ? "login" : "forbidden" });
        return;
      }
      const latest = await getBooking(booking.id).catch(() => null);
      if (latest && latest.vehicle.host_id !== hostId) {
        setState({ kind: "forbidden" });
        return;
      }
      if (latest) setState({ kind: "detail", booking: latest, hostId });
      if (latest?.status_booking === selected) {
        setNotice("Status pesanan berhasil diperbarui.");
      } else {
        setNeedsRefresh(!latest);
        setError(latest
          ? bookingErrorMessage(error, "Status terbaru sudah dimuat. Periksa sebelum mencoba lagi.")
          : "Status pesanan belum bisa dipastikan. Muat ulang sebelum mencoba lagi.");
      }
    } finally {
      setSelected(undefined);
      setBusy(false);
      changing.current = false;
    }
  }

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {id !== undefined && <Link href={hostDashboardHref(undefined, filter)} className={`${textLink} mb-3`}>← Pesanan masuk</Link>}
        {state.kind === "loading" && <p role="status" className={panel}>Memuat pesanan Host…</p>}
        {(state.kind === "login" || state.kind === "forbidden") && (
          <div className={panel}>
            <h1 className="text-2xl font-bold">{state.kind === "login" ? "Masuk untuk membuka dashboard Host" : "Akses dashboard Host dibatasi"}</h1>
            <p className="mt-2 text-[#465454]">Dashboard ini hanya tersedia untuk akun pemilik kendaraan yang terverifikasi.</p>
            {state.kind === "login" && <Link href={loginHref(hostDashboardHref(id, filter))} className={`${primaryLink} mt-4`}>Masuk</Link>}
          </div>
        )}
        {state.kind === "error" && (
          <div className={panel}>
            <h1 className="text-2xl font-bold">Pesanan tidak dapat dimuat</h1>
            <p role="alert" className="my-3 text-[#A33D36]">{state.message}</p>
            <Button type="button" size="small" onClick={retry}>Coba lagi</Button>
          </div>
        )}
        {state.kind === "list" && <HostList bookings={state.bookings} filter={filter} />}
        {state.kind === "detail" && (
          <>
            <p className="text-sm font-semibold text-[#0F5B5B]">Pesanan #{state.booking.id}</p>
            <h1 className="mb-5 mt-1 text-3xl font-bold tracking-tight">{state.booking.vehicle.merk_model}</h1>
            {state.booking.status_booking === "COMPLETED" && notice && <p role="status" className="mb-4 rounded-lg bg-[#EBF4EE] p-3 text-sm text-[#2D624C]">{notice}</p>}
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <section className={panel}>
                <h2 className="mb-3 text-xl font-bold">Detail pesanan</h2>
                <StatusBadge status={state.booking.status_booking} />
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-4"><dt>Penyewa</dt><dd className="font-medium">{state.booking.guest?.name || "Nama belum tersedia"}</dd></div>
                  <div className="flex flex-wrap justify-between gap-x-4"><dt>Tanggal sewa</dt><dd>{dateRange(state.booking)}</dd></div>
                  <div className="flex justify-between gap-4"><dt>Durasi</dt><dd>{state.booking.durationDays} hari</dd></div>
                  <div className="flex flex-wrap justify-between gap-x-4"><dt>Pembayaran simulasi</dt><dd>{state.booking.payment?.status_pembayaran === "PAID" ? "Berhasil" : state.booking.payment?.status_pembayaran === "FAILED" ? "Gagal" : "Belum dibayar"}</dd></div>
                  <div className="flex justify-between gap-4 border-t border-[#EBEEEA] pt-3 font-semibold"><dt>Total sewa</dt><dd>{rupiah.format(state.booking.totalHarga)}</dd></div>
                </dl>
              </section>
              {state.booking.status_booking === "COMPLETED" ? (
                <BookingReview booking={state.booking} userId={state.hostId} perspective="host" returnPath={hostDashboardHref(id, filter)} />
              ) : (
                <section className={panel}>
                  <h2 className="text-xl font-bold">Kelola pesanan</h2>
                  {photoStage && <p role="status" className="mt-2 text-sm text-[#465454]">
                    {condition.saving ? `Menyimpan foto ${photoStageLabel}…`
                      : photoCount !== undefined ? `${photoCount} dari ${conditionPhotoAngles.length} foto ${photoStageLabel} tersimpan.`
                        : condition.loadError ? `Jumlah foto ${photoStageLabel} belum bisa diperiksa.`
                          : `Memuat jumlah foto ${photoStageLabel}…`}
                  </p>}
                  {notice && <p role="status" className="mt-3 rounded-lg bg-[#EBF4EE] p-3 text-sm text-[#2D624C]">{notice}</p>}
                  {error && <p role="alert" className="mt-3 rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
                  {needsRefresh ? <Button type="button" size="small" className="mt-4" onClick={retry}>Muat ulang status</Button>
                    : selected ? (
                      <div className="mt-4 space-y-3">
                        <p className="text-sm text-[#465454]">{hostActions[selected].prompt}</p>
                        {selected === "CANCELLED" && state.booking.payment?.status_pembayaran === "PAID" && (
                          <p className="rounded-lg bg-[#FCF2DF] p-3 text-sm text-[#80521B]">Pembayaran simulasi tetap tercatat setelah pesanan dibatalkan.</p>
                        )}
                        {confirmingPhotoStage && (photosIncomplete || condition.loadError) && (
                          <p className="rounded-lg bg-[#FCF2DF] p-3 text-sm text-[#80521B]">
                            {condition.loadError ? "Daftar foto gagal dimuat. " : "Foto tahap ini belum lengkap. "}
                            Setelah status berubah, foto {photoStageLabel} terkunci.
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {confirmingPhotoStage && photosIncomplete && !busy && (
                            <a href="#foto-kondisi" className={primaryLink}>Lengkapi foto</a>
                          )}
                          {confirmingPhotoStage && condition.loadError && (
                            <Button type="button" size="small" disabled={busy} onClick={condition.retry}>Muat ulang foto</Button>
                          )}
                          <Button type="button" size="small" onClick={() => void changeStatus()} isLoading={busy}
                            disabled={condition.saving || (confirmingPhotoStage && checkingPhotos)}
                            variant={confirmingPhotoStage && (photosIncomplete || condition.loadError) ? "secondary" : "primary"}>
                            {!confirmingPhotoStage ? "Konfirmasi"
                              : condition.loadError ? "Lanjutkan tanpa memeriksa foto"
                                : photosIncomplete ? "Lanjutkan tanpa foto lengkap" : "Konfirmasi"}
                          </Button>
                          <Button type="button" size="small" variant="ghost" disabled={busy} onClick={() => setSelected(undefined)}>Kembali</Button>
                        </div>
                      </div>
                    ) : actionsForHost(state.booking.status_booking).length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {actionsForHost(state.booking.status_booking).map((action) => (
                          <Button key={action} type="button" size="small" variant={action === "CANCELLED" ? "secondary" : "primary"} onClick={() => {
                            setNotice("");
                            setError("");
                            setSelected(action);
                          }}>{hostActions[action].label}</Button>
                        ))}
                      </div>
                    ) : <p className="mt-3 text-sm text-[#465454]">Pesanan ini sudah ditutup.</p>}
                </section>
              )}
            </div>
            <BookingConditionPhotos key={state.booking.id} bookingId={state.booking.id} status={state.booking.status_booking} condition={condition} allowComparison readOnly={busy} />
          </>
        )}
      </main>
    </div>
  );
}
