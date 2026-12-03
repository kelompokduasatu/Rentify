"use client";

import { useEffect, useId, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import BookingDamageComparison from "@/components/BookingDamageComparison";
import {
  bookingErrorMessage,
  conditionPhotoSrc,
  listConditionPhotos,
  saveConditionPhoto,
  type BookingStatus,
  type ConditionAngle,
  type ConditionPhase,
  type ConditionPhotoList,
} from "@/lib/bookings";

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotoBytes = 5 * 1024 * 1024;
const angles = [
  ["FRONT", "Depan"], ["REAR", "Belakang"], ["LEFT", "Sisi kiri"],
  ["RIGHT", "Sisi kanan"], ["INTERIOR", "Interior"],
] as const satisfies readonly (readonly [ConditionAngle, string])[];
const phases = [
  ["CHECK_IN", "serah terima"], ["CHECK_OUT", "pengembalian"],
] as const satisfies readonly (readonly [ConditionPhase, string])[];

function ConditionPhoto({ label, editable, savedSrc, save }: {
  label: string;
  editable: boolean;
  savedSrc?: string;
  save: (imageBase64: string) => Promise<void>;
}) {
  const id = useId();
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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
    setPhoto({ file, url: URL.createObjectURL(file) });
  }

  async function submitPhoto() {
    if (!photo || !editable || saving) return;
    setSaving(true);
    setError("");
    try {
      const imageBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Foto tidak bisa dibaca."));
        reader.readAsDataURL(photo.file);
      });
      await save(imageBase64);
      setPhoto(undefined);
    } catch (error) {
      setError(bookingErrorMessage(error, "Foto belum bisa disimpan. Coba lagi."));
    } finally {
      setSaving(false);
    }
  }

  const pendingPhoto = editable ? photo : undefined;
  const source = pendingPhoto?.url ?? savedSrc;

  return (
    <div className="min-w-0 rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-3">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-white">
        {source ? (
          // Both blob previews and authenticated images load in the browser.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={source} alt={`Foto ${label}`} className="h-full w-full object-contain" />
        ) : (
          <span className="px-2 text-center text-xs text-[#465454]">Belum ada foto</span>
        )}
      </div>
      {pendingPhoto && <p className="mt-2 break-all text-xs text-[#465454]">{pendingPhoto.file.name} · Belum disimpan</p>}
      {!pendingPhoto && savedSrc && <p role="status" className="mt-2 text-xs text-[#2D624C]">Foto tersimpan</p>}
      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2">
          <input
            id={id}
            type="file"
            accept={photoTypes.join(",")}
            disabled={saving}
            onChange={choosePhoto}
            onClick={() => setError("")}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className="peer sr-only"
          />
          <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF] peer-focus-visible:ring-2 peer-focus-visible:ring-[#0F5B5B] peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
            {source ? "Ganti foto" : "Pilih foto"}<span className="sr-only"> {label}</span>
          </label>
          {pendingPhoto && (
            <>
              <Button type="button" size="small" isLoading={saving} onClick={() => void submitPhoto()}>
                Simpan foto<span className="sr-only"> {label}</span>
              </Button>
              <Button type="button" variant="ghost" size="small" disabled={saving} onClick={() => {
                setError("");
                setPhoto(undefined);
                document.getElementById(id)?.focus();
              }}>
                Batal<span className="sr-only"> memilih foto {label}</span>
              </Button>
            </>
          )}
        </div>
      )}
      {error && editable && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-[#A33D36]">{error}</p>}
    </div>
  );
}

export default function BookingConditionPhotos({ bookingId, status, allowComparison = false }: {
  bookingId: number;
  status: BookingStatus;
  allowComparison?: boolean;
}) {
  const titleId = useId();
  const [photoList, setPhotoList] = useState<ConditionPhotoList>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const isCheckIn = status === "CONFIRMED";
  const isCheckOut = status === "ONGOING";
  const isCompleted = status === "COMPLETED";
  const visible = isCheckIn || isCheckOut || isCompleted;

  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    listConditionPhotos(bookingId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setPhotoList(result); })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(bookingErrorMessage(error, "Foto kondisi belum bisa dimuat."));
        }
      });
    return () => controller.abort();
  }, [bookingId, visible, isCompleted, attempt]);

  async function save(phase: ConditionPhase, angle: ConditionAngle, imageBase64: string) {
    const updated = await saveConditionPhoto(bookingId, phase, angle, imageBase64);
    setPhotoList((current) => ({
      ...current,
      photos: [...(current?.photos ?? []).filter((photo) => photo.tipe_laporan !== phase || photo.angle !== angle), updated],
    }));
  }

  if (!visible) return null;
  const photos = photoList?.photos;
  const canCompare = allowComparison && isCompleted && photoList?.comparisonAvailable;
  const pairedAngles = canCompare ? angles.filter(([angle]) => phases.every(([phase]) =>
    photos?.some((photo) => photo.angle === angle && photo.tipe_laporan === phase),
  )) : [];

  return (
    <section aria-labelledby={titleId} className="mt-5 rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6">
      <h2 id={titleId} className="text-xl font-bold">Foto kondisi kendaraan</h2>
      <p className="mt-2 text-sm text-[#465454]">
        {isCheckIn
          ? "Ambil foto kondisi kendaraan saat serah terima."
          : isCheckOut
            ? "Ambil foto pengembalian dari sudut yang sama seperti saat serah terima."
            : "Bandingkan foto kendaraan saat serah terima dan pengembalian."}
        {(isCheckIn || isCheckOut) && " Format JPG, PNG, atau WebP, maksimal 5 MB per foto."}
      </p>
      {canCompare && <p className="mt-2 text-sm text-[#465454]">
        {pairedAngles.length
          ? "Analisis mengirim dua foto pada sudut yang dipilih ke Gemini. Periksa hasilnya bersama foto asli."
          : "Analisis tersedia setelah kedua foto pada satu sudut tersimpan."}
      </p>}
      {loadError && (
        <div className="mt-3">
          <p role="alert" className="text-sm text-[#A33D36]">{loadError}</p>
          <Button type="button" variant="outline" size="small" className="mt-2" onClick={() => {
            setLoadError("");
            setAttempt((value) => value + 1);
          }}>Coba lagi</Button>
        </div>
      )}
      {!photos && !loadError && <p role="status" className="mt-3 text-sm">Memuat foto kondisi…</p>}
      {photos && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 text-sm font-semibold text-[#0F5B5B]">
            <p>Serah terima (check-in)</p>
            <p>Pengembalian (check-out)</p>
          </div>
          <div className="mt-3 space-y-4">
            {angles.map(([angle, angleLabel]) => (
              <div key={angle}>
                <h3 className="mb-2 text-sm font-semibold">{angleLabel}</h3>
                <div className="grid grid-cols-2 gap-3">
                  {phases.map(([phase, phaseLabel]) => {
                    const photo = photos.find((item) => item.tipe_laporan === phase && item.angle === angle);
                    return (
                      <ConditionPhoto
                        key={phase}
                        label={`${angleLabel.toLowerCase()} saat ${phaseLabel}`}
                        editable={phase === "CHECK_IN" ? isCheckIn : isCheckOut}
                        savedSrc={photo ? conditionPhotoSrc(bookingId, photo) : undefined}
                        save={(imageBase64) => save(phase, angle, imageBase64)}
                      />
                    );
                  })}
                </div>
                {pairedAngles.some(([pairedAngle]) => pairedAngle === angle) && (
                  <BookingDamageComparison bookingId={bookingId} angle={angle} angleLabel={angleLabel} />
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
