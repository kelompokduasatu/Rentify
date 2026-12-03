"use client";

import { useEffect, useId, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import type { BookingStatus } from "@/lib/bookings";

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotoBytes = 5 * 1024 * 1024;
const angles = ["Depan", "Belakang", "Sisi kiri", "Sisi kanan", "Interior"];

function ConditionPhoto({ label, editable }: { label: string; editable: boolean }) {
  const id = useId();
  const [photo, setPhoto] = useState<{ name: string; url: string }>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!photoTypes.includes(file.type)) {
      setError("Pilih gambar JPG, PNG, atau WebP.");
      return;
    }
    if (file.size === 0 || file.size > maxPhotoBytes) {
      setError("Ukuran foto harus lebih dari 0 dan maksimal 5 MB.");
      return;
    }
    setError("");
    setPhoto({ name: file.name, url: URL.createObjectURL(file) });
  }

  return (
    <div className="min-w-0 rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-3">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-white">
        {photo ? (
          // Blob URLs only exist in the browser.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.url} alt={`Pratinjau ${label}`} className="h-full w-full object-contain" />
        ) : (
          <span className="px-2 text-center text-xs text-[#465454]">Belum ada foto</span>
        )}
      </div>
      {photo && <p className="mt-2 break-all text-xs text-[#465454]">{photo.name}</p>}
      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2">
          <input
            id={id}
            type="file"
            accept={photoTypes.join(",")}
            onChange={choosePhoto}
            onClick={() => setError("")}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className="peer sr-only"
          />
          <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF] peer-focus-visible:ring-2 peer-focus-visible:ring-[#0F5B5B]">
            {photo ? "Ganti foto" : "Pilih foto"}<span className="sr-only"> {label}</span>
          </label>
          {photo && (
            <Button type="button" variant="ghost" size="small" className="px-2" onClick={() => {
              setError("");
              setPhoto(undefined);
              document.getElementById(id)?.focus();
            }}>
              Hapus<span className="sr-only"> foto {label}</span>
            </Button>
          )}
        </div>
      )}
      {error && editable && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-[#A33D36]">{error}</p>}
    </div>
  );
}

export default function BookingConditionPhotos({ status }: { status: BookingStatus }) {
  const titleId = useId();
  const isCheckIn = status === "CONFIRMED";
  const isCheckOut = status === "ONGOING";
  if (!isCheckIn && !isCheckOut) return null;

  return (
    <section aria-labelledby={titleId} className="mt-5 rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6">
      <h2 id={titleId} className="text-xl font-bold">Foto kondisi kendaraan</h2>
      <p className="mt-2 text-sm text-[#465454]">
        {isCheckIn
          ? "Ambil foto kondisi kendaraan saat serah terima."
          : "Ambil foto saat pengembalian. Gunakan sudut yang sama seperti saat serah terima."}
        {" "}Format JPG, PNG, atau WebP, maksimal 5 MB per foto.
      </p>
      <p className="mt-3 rounded-lg bg-[#E8F2EF] p-3 text-sm text-[#0F5B5B]">
        Foto hanya tampil sebagai pratinjau di halaman ini. Pilihan foto hilang saat halaman ditutup.
      </p>
      <div className="mt-5 grid grid-cols-2 gap-3 text-sm font-semibold text-[#0F5B5B]">
        <p>Serah terima (check-in)</p>
        <p>Pengembalian (check-out)</p>
      </div>
      <div className="mt-3 space-y-4">
        {angles.map((angle) => (
          <div key={angle}>
            <h3 className="mb-2 text-sm font-semibold">{angle}</h3>
            <div className="grid grid-cols-2 gap-3">
              <ConditionPhoto label={`${angle.toLowerCase()} saat serah terima`} editable={isCheckIn} />
              <ConditionPhoto label={`${angle.toLowerCase()} saat pengembalian`} editable={isCheckOut} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
