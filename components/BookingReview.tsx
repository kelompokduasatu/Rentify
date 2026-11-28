"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { BookingError, createReview, getBooking, loginHref, type Booking, type Review } from "@/lib/bookings";
import Link from "next/link";
import { readSession } from "@/lib/session";

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";

function findReview(booking: Booking, userId: string) {
  return booking.reviews?.find((review) => review.reviewer_id === userId);
}

export default function BookingReview({ booking, userId, perspective, returnPath }: {
  booking: Booking;
  userId: string;
  perspective: "guest" | "host";
  returnPath: string;
}) {
  const [review, setReview] = useState<Review | undefined>(() => findReview(booking, userId));
  const [rating, setRating] = useState(0);
  const [testimoni, setTestimoni] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [loginRequired, setLoginRequired] = useState(false);
  const [closed, setClosed] = useState(false);
  const active = useRef(false);

  async function reconcile() {
    const current = await getBooking(booking.id);
    const prior = findReview(current, userId);
    if (prior) setReview(prior);
    if (current.status_booking !== "COMPLETED") setClosed(true);
    setNeedsCheck(false);
    return Boolean(prior) || current.status_booking !== "COMPLETED";
  }

  async function run(action: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const session = await readSession();
      if (!session || session.id !== userId) {
        setLoginRequired(true);
        return;
      }
      await action();
    } catch (failure) {
      if (failure instanceof BookingError && failure.status === 401) setLoginRequired(true);
      else setError(failure instanceof BookingError ? failure.message : "Layanan ulasan belum bisa dihubungi. Coba lagi.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsCheck || !rating || testimoni.trim().length < 5 || testimoni.trim().length > 1000) {
      setError("Pilih 1–5 bintang dan tulis ulasan 5–1.000 karakter.");
      return;
    }
    void run(async () => {
      try {
        setReview(await createReview(booking.id, rating, testimoni.trim()));
      } catch (failure) {
        if (failure instanceof BookingError && failure.status < 500 && failure.status !== 409) throw failure;
        setNeedsCheck(true);
        setError("Status pengiriman belum diketahui. Periksa ulasan sebelum mencoba lagi.");
        try {
          if (await reconcile()) return;
        } catch {
          return;
        }
        throw failure;
      }
    });
  }

  return (
    <section id="ulasan" aria-label="Ulasan pesanan" className={`${panel} scroll-mt-24`}>
      <h2 className="text-xl font-bold">{review ? "Ulasan kamu" : "Beri ulasan"}</h2>
      {review ? (
        <>
          <p role="status" className="mt-3 text-sm font-semibold text-[#2D624C]">Ulasan sudah dikirim.</p>
          <p className="mt-2 text-sm font-semibold text-[#80521B]">★ {review.rating} dari 5</p>
          <p className="mt-2 whitespace-pre-line break-words text-sm text-[#465454]">{review.testimoni}</p>
        </>
      ) : loginRequired ? (
        <div className="mt-3">
          <p className="text-sm text-[#465454]">Masuk kembali dengan akun yang terlibat dalam pesanan ini.</p>
          <Link href={loginHref(returnPath)} className="mt-3 inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline">Masuk</Link>
        </div>
      ) : closed ? (
        <p role="status" className="mt-3 text-sm text-[#465454]">Pesanan ini belum bisa diulas.</p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4" aria-busy={busy}>
          <p className="text-sm text-[#465454]">{perspective === "guest"
            ? "Bagikan pengalamanmu dengan kendaraan dan pemiliknya."
            : "Bagikan pengalamanmu dengan penyewa kendaraan ini."}</p>
          <fieldset disabled={busy || needsCheck} className="space-y-4">
            <fieldset>
              <legend className="text-sm font-semibold">Rating</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((value) => (
                  <label key={value} className="cursor-pointer">
                    <input className="peer sr-only" type="radio" name="rating" value={value}
                      aria-label={`${value} bintang`} checked={rating === value}
                      onChange={() => { setRating(value); setError(""); }} />
                    <span aria-hidden="true" className={`inline-flex size-11 items-center justify-center rounded-lg border border-[#84928D] text-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5B5B] ${value <= rating ? "bg-[#FCF2DF] text-[#80521B]" : "bg-white text-[#465454]"}`}>
                      {value <= rating ? "★" : "☆"}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-[#465454]">{rating ? `${rating} dari 5 bintang` : "Pilih jumlah bintang dari 1 sampai 5."}</p>
            </fieldset>
            <label htmlFor={`review-${booking.id}`} className="block text-sm font-semibold">
              Ulasan tertulis
              <textarea id={`review-${booking.id}`} value={testimoni} maxLength={1000} rows={4}
                aria-describedby={`review-help-${booking.id}`}
                className="mt-2 w-full rounded-lg border border-[#84928D] bg-white p-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-[#0F5B5B]"
                onChange={(event) => { setTestimoni(event.target.value); setError(""); }} />
            </label>
            <p id={`review-help-${booking.id}`} className="text-xs text-[#465454]">5–1.000 karakter · {testimoni.length}/1.000</p>
          </fieldset>
          {error && <p role="alert" className="rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
          {needsCheck ? (
            <Button type="button" isLoading={busy} onClick={() => void run(async () => {
              if (!await reconcile()) setError("Belum ada ulasan yang tersimpan. Kamu bisa mencoba lagi.");
            })}>Periksa ulasan</Button>
          ) : <Button type="submit" isLoading={busy}>Kirim ulasan</Button>}
        </form>
      )}
    </section>
  );
}
