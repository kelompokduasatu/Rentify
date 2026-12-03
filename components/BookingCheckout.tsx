"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import BookingConditionPhotos from "@/components/BookingConditionPhotos";
import BookingReview from "@/components/BookingReview";
import { Button } from "@/components/ui/Button";
import { readSession } from "@/lib/session";
import { BookingError, bookingErrorMessage, bookingLabels, cancelBooking, getBooking, loginHref, simulatePayment, type Booking, type PaymentMethod } from "@/lib/bookings";
import { rentalDate, rupiah } from "@/lib/format";
import { useBookingConditionPhotos } from "@/lib/use-booking-condition-photos";

type LoadState =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "error"; message: string }
  | { kind: "ready"; booking: Booking; userId: string };

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";

export default function BookingCheckout({ id }: { id: number }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const pendingAction = useRef(false);
  const ownBooking = state.kind === "ready" && state.booking.guest_id === state.userId ? state.booking : undefined;
  const condition = useBookingConditionPhotos(ownBooking?.id, ownBooking?.status_booking);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const user = await readSession(controller.signal);
        if (!user) {
          if (!controller.signal.aborted) setState({ kind: "login" });
          return;
        }
        const booking = await getBooking(id, controller.signal);
        if (!controller.signal.aborted) setState({ kind: "ready", booking, userId: user.id });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState(error instanceof BookingError && error.status === 401
          ? { kind: "login" }
          : { kind: "error", message: bookingErrorMessage(error, "Tidak dapat memuat pemesanan. Coba lagi.") });
      }
    }
    void load();
    return () => controller.abort();
  }, [id, attempt]);

  function retry() {
    setError("");
    setNeedsRefresh(false);
    setCancelling(false);
    setState({ kind: "loading" });
    setAttempt((value) => value + 1);
  }

  async function update(action: () => Promise<Booking>, fallback: string) {
    if (needsRefresh || pendingAction.current || state.kind !== "ready") return;
    pendingAction.current = true;
    setBusy(true);
    setError("");
    try {
      const booking = await action();
      setState({ ...state, booking });
      setCancelling(false);
    } catch (error) {
      if (error instanceof BookingError && error.status === 401) {
        setState({ kind: "login" });
        return;
      }
      const latest = await getBooking(id).catch(() => null);
      if (latest) {
        setState({ ...state, booking: latest });
        if (latest.status_booking !== "PENDING") {
          setCancelling(false);
          return;
        }
      }
      setNeedsRefresh(!latest);
      setError(!latest ? fallback : bookingErrorMessage(error, fallback));
    } finally {
      setBusy(false);
      pendingAction.current = false;
    }
  }

  function pay(event: FormEvent<HTMLFormElement>, booking: Booking) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const method = form.get("method") as PaymentMethod;
    const outcome = form.get("outcome") === "FAILED" ? "FAILED" : "PAID";
    void update(async () => {
      const result = await simulatePayment(id, method, outcome);
      return { ...booking, ...result.booking, payment: result.payment };
    }, "Status pembayaran belum bisa dipastikan. Muat ulang sebelum mencoba lagi.");
  }

  if (state.kind === "loading") return <p role="status" className={panel}>Memuat pemesanan…</p>;
  if (state.kind === "login") return (
    <div className={panel}>
      <h1 className="text-2xl font-bold">Masuk untuk melanjutkan</h1>
      <p className="mt-2 text-[#465454]">Masuk dengan akun yang digunakan untuk memesan kendaraan.</p>
      <Link className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-5 font-semibold text-white" href={loginHref(`/bookings/${id}`)}>Masuk</Link>
    </div>
  );
  if (state.kind === "error") return (
    <div className={panel}>
      <h1 className="text-2xl font-bold">Pemesanan tidak dapat dibuka</h1>
      <p role="alert" className="my-3 text-[#A33D36]">{state.message}</p>
      <Button type="button" size="small" onClick={retry}>Coba lagi</Button>
    </div>
  );
  const { booking, userId } = state;
  const owner = booking.guest_id === userId;
  const payable = owner && booking.status_booking === "PENDING";
  return (
    <>
      <header className="mb-6">
        <p className="text-sm font-semibold text-[#0F5B5B]">Pemesanan #{booking.id}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{booking.vehicle.merk_model}</h1>
        <p className="mt-2 text-[#465454]">{booking.vehicle.lokasi}</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="text-xl font-bold">Ringkasan pemesanan</h2>
          <p role="status" className="mt-3 font-semibold text-[#0F5B5B]">{bookingLabels[booking.status_booking]}</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex flex-wrap justify-between gap-x-4"><dt>Tanggal sewa</dt><dd>{rentalDate.formatRange(new Date(booking.tanggal_mulai), new Date(booking.tanggal_selesai))}</dd></div>
            <div className="flex justify-between gap-4"><dt>Durasi</dt><dd>{booking.durationDays} hari</dd></div>
            <div className="flex justify-between gap-4 border-t border-[#EBEEEA] pt-3 font-bold"><dt>Total sewa</dt><dd>{rupiah.format(booking.totalHarga)}</dd></div>
          </dl>
          {booking.payment?.status_pembayaran === "PAID" && (
            <p className="mt-4 rounded-lg bg-[#EBF4EE] p-3 text-sm text-[#2D624C]">Pembayaran simulasi berhasil.</p>
          )}
          {booking.payment?.status_pembayaran === "FAILED" && payable && (
            <p className="mt-4 rounded-lg bg-[#FCF2DF] p-3 text-sm text-[#80521B]">Percobaan pembayaran sebelumnya gagal. Pemesanan masih menunggu pembayaran.</p>
          )}
        </section>
        {owner && booking.status_booking === "COMPLETED" && (
          <BookingReview booking={booking} userId={userId} perspective="guest" returnPath={`/bookings/${id}`} />
        )}
        {payable && (
          <section className={panel}>
            <h2 className="text-xl font-bold">Simulasi pembayaran</h2>
            <p className="mt-2 text-sm text-[#465454]">Tidak ada uang yang ditagihkan. Jangan masukkan data pembayaran asli.</p>
            <form className="mt-4 space-y-4" onSubmit={(event) => pay(event, booking)}>
              <fieldset disabled={busy || cancelling || needsRefresh} className="space-y-4">
                <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor="payment-method">
                  Metode simulasi
                  <select id="payment-method" name="method" className="min-h-11 rounded-lg border border-[#84928D] bg-white px-3 text-base">
                    <option value="VIRTUAL_ACCOUNT">Virtual account</option>
                    <option value="E_WALLET">Dompet digital</option>
                    <option value="BANK_TRANSFER">Transfer bank</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor="payment-outcome">
                  Skenario simulasi
                  <select id="payment-outcome" name="outcome" className="min-h-11 rounded-lg border border-[#84928D] bg-white px-3 text-base">
                    <option value="PAID">Pembayaran berhasil</option>
                    <option value="FAILED">Pembayaran gagal</option>
                  </select>
                </label>
              </fieldset>
              <Button type="submit" className="w-full" isLoading={busy && !cancelling} disabled={cancelling || needsRefresh}>Jalankan simulasi</Button>
            </form>
            {cancelling ? (
              <div className="mt-4 space-y-2 rounded-lg bg-[#FCF2DF] p-3 text-sm text-[#80521B]">
                <p>Batalkan pemesanan ini dan lepaskan tanggal yang dipesan?</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="small" isLoading={busy} disabled={needsRefresh} onClick={() => void update(async () => {
                    await cancelBooking(id);
                    return { ...booking, status_booking: "CANCELLED" };
                  }, "Status pembatalan belum bisa dipastikan. Muat ulang sebelum mencoba lagi.")}>Ya, batalkan</Button>
                  <Button type="button" size="small" variant="ghost" disabled={busy} onClick={() => setCancelling(false)}>Kembali</Button>
                </div>
              </div>
            ) : (
              <Button type="button" size="small" variant="ghost" className="mt-3" disabled={busy || needsRefresh} onClick={() => {
                setError("");
                setCancelling(true);
              }}>Batalkan pemesanan</Button>
            )}
            {error && (
              <div className="mt-3 rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">
                <p role="alert">{error}</p>
                <button type="button" onClick={retry} className="mt-2 min-h-9 font-semibold underline">Muat ulang status</button>
              </div>
            )}
          </section>
        )}
      </div>
      {owner && <BookingConditionPhotos key={booking.id} bookingId={booking.id} status={booking.status_booking} condition={condition} />}
    </>
  );
}
