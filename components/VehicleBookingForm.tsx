"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { readSession } from "@/lib/session";
import { BookingError, bookingErrorMessage, createBooking, listBookings, loginHref } from "@/lib/bookings";
import { rentalDate, rupiah } from "@/lib/format";

interface Props {
  vehicleId: number;
  hostId: string;
  dailyPrice: number;
  occupied: { tanggal_mulai: string; tanggal_selesai: string }[];
  initialStart: string;
  initialEnd: string;
  today: string;
  catalogQuery: string;
}

function isoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

export default function VehicleBookingForm({ vehicleId, hostId, dailyPrice, occupied, initialStart, initialEnd, today, catalogQuery }: Props) {
  const router = useRouter();
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const [start, setStart] = useState(isoDate(initialStart) ? initialStart : "");
  const [end, setEnd] = useState(isoDate(initialEnd) ? initialEnd : "");
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signInRequired, setSignInRequired] = useState(false);
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000);
  const dateQuery = new URLSearchParams(catalogQuery);
  dateQuery.set("mulai", start);
  dateQuery.set("selesai", end);

  function reviewDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isoDate(start) || !isoDate(end) || start < today || days < 1 || days > 90) {
      setError("Pilih tanggal mulai dan selesai yang valid. Durasi sewa 1–90 hari.");
    } else if (occupied.some((range) => start < range.tanggal_selesai && end > range.tanggal_mulai)) {
      setError("Tanggal yang dipilih bertabrakan dengan jadwal terisi.");
    } else {
      setError("");
      setSignInRequired(false);
      setReviewing(true);
      requestAnimationFrame(() => reviewHeading.current?.focus());
    }
  }

  async function reserve() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    setSignInRequired(false);
    let navigating = false;
    try {
      const user = await readSession();
      if (!user) {
        setSignInRequired(true);
        return;
      }
      if (user.id === hostId) {
        setError("Kamu tidak dapat menyewa kendaraan milikmu sendiri.");
        return;
      }
      try {
        const booking = await createBooking(vehicleId, start, end);
        navigating = true;
        router.push(`/bookings/${booking.id}`);
      } catch (error) {
        if (error instanceof BookingError && error.status === 401) {
          setSignInRequired(true);
          return;
        }
        if (!(error instanceof BookingError) || error.status === 409 || error.status >= 500) {
          const existing = await listBookings().catch(() => []);
          const match = existing.find((booking) => booking.vehicle_id === vehicleId &&
            booking.tanggal_mulai === start && booking.tanggal_selesai === end &&
            booking.status_booking === "PENDING");
          if (match) {
            navigating = true;
            router.push(`/bookings/${match.id}`);
            return;
          }
        }
        setError(bookingErrorMessage(error, "Status pemesanan belum bisa dipastikan. Periksa Pesanan saya sebelum mencoba lagi."));
      }
    } catch {
      setError("Sesi akun tidak dapat diperiksa. Coba lagi.");
    } finally {
      if (!navigating) {
        setBusy(false);
        submitting.current = false;
      }
    }
  }

  return (
    <section className="mt-5 border-t border-[#EBEEEA] pt-5">
      {reviewing ? (
        <div className="space-y-3">
          <h3 ref={reviewHeading} tabIndex={-1} className="font-semibold">Tinjau tanggal sewa</h3>
          <p className="text-sm text-[#465454]">{rentalDate.formatRange(new Date(start), new Date(end))} · {days} hari</p>
          <p className="text-sm">Perkiraan total <strong>{rupiah.format(days * dailyPrice)}</strong></p>
          <p className="text-sm text-[#465454]">Total akhir akan ditampilkan sebelum pembayaran.</p>
          {signInRequired ? (
            <Link href={loginHref(`/vehicles/${vehicleId}?${dateQuery}`)} className="inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-4 font-semibold text-white">
              Masuk untuk memesan
            </Link>
          ) : (
            <Button type="button" size="small" onClick={reserve} isLoading={busy}>Buat pemesanan</Button>
          )}
          <Button type="button" size="small" variant="ghost" disabled={busy} onClick={() => {
            setReviewing(false);
            setError("");
          }}>Ubah tanggal</Button>
        </div>
      ) : (
        <form onSubmit={reviewDates} className="space-y-3">
          <h3 className="font-semibold">Pilih tanggal sewa</h3>
          <Input label="Tanggal mulai" type="date" min={today} value={start} required onChange={(event) => setStart(event.target.value)} />
          <Input label="Tanggal selesai" type="date" min={start || today} value={end} required onChange={(event) => setEnd(event.target.value)} />
          <Button type="submit" size="small" className="w-full">Tinjau pemesanan</Button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
    </section>
  );
}
