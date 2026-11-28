"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/Button";
import { BookingError, bookingErrorMessage, bookingLabels, listBookings, loginHref, type Booking } from "@/lib/bookings";
import { rentalDate, rupiah } from "@/lib/format";

type BookingsState = "loading" | "login" | Booking[] | { error: string };
const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm";
const link = "inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline";

export default function BookingsPage() {
  const [state, setState] = useState<BookingsState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listBookings(controller.signal).then((bookings) => {
      if (!controller.signal.aborted) setState(bookings);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setState(error instanceof BookingError && error.status === 401 ? "login" :
        { error: bookingErrorMessage(error, "Tidak dapat memuat daftar pemesanan.") });
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="mb-5 text-3xl font-bold tracking-tight">Pesanan saya</h1>
        {state === "loading" ? <p role="status" className={panel}>Memuat pemesanan…</p>
          : state === "login" ? <div className={panel}>
            <p>Masuk untuk melihat atau melanjutkan pemesanan.</p>
            <Link href={loginHref("/bookings")} className={link}>Masuk</Link>
          </div>
          : !Array.isArray(state) ? <div className={panel}>
            <p role="alert" className="mb-3 text-[#A33D36]">{state.error}</p>
            <Button type="button" size="small" onClick={() => {
              setState("loading");
              setAttempt((value) => value + 1);
            }}>Coba lagi</Button>
          </div>
          : state.length === 0 ? <div className={panel}>
            <p>Belum ada pemesanan kendaraan.</p>
            <Link href="/vehicles" className={link}>Jelajahi kendaraan</Link>
          </div> : (
            <ul className="space-y-4">
              {state.map((booking) => (
                <li key={booking.id} className={panel}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">{booking.vehicle.merk_model}</h2>
                      <p className="mt-1 text-sm text-[#465454]">#{booking.id} · {rentalDate.formatRange(new Date(booking.tanggal_mulai), new Date(booking.tanggal_selesai))}</p>
                    </div>
                    <p className="rounded-lg bg-[#E8F2EF] px-3 py-1 text-sm font-semibold text-[#0F5B5B]">{bookingLabels[booking.status_booking]}</p>
                  </div>
                  <p className="mt-3 font-semibold">{rupiah.format(booking.totalHarga)}</p>
                  <Link href={`/bookings/${booking.id}`} aria-label={`Lihat pemesanan #${booking.id}`} className={link}>Lihat pemesanan</Link>
                </li>
              ))}
            </ul>
          )}
      </main>
    </div>
  );
}
