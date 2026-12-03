import { useEffect, useState } from "react";
import {
  bookingErrorMessage, listConditionPhotos, saveConditionPhoto,
  type BookingStatus, type ConditionAngle, type ConditionPhase, type ConditionPhotoList,
} from "@/lib/bookings";

type PhotoSnapshot = { scope: string; attempt: number } & (
  | { data: ConditionPhotoList; error?: never }
  | { error: string; data?: never }
);

export function useBookingConditionPhotos(bookingId?: number, status?: BookingStatus) {
  const visible = bookingId !== undefined && (status === "CONFIRMED" || status === "ONGOING" || status === "COMPLETED");
  const scope = visible ? `${bookingId}:${status}` : undefined;
  const [snapshot, setSnapshot] = useState<PhotoSnapshot>();
  const [attempt, setAttempt] = useState(0);
  const [saves, setSaves] = useState(0);
  const current = snapshot?.scope === scope && snapshot?.attempt === attempt ? snapshot : undefined;

  useEffect(() => {
    if (bookingId === undefined || !scope) return;
    const controller = new AbortController();
    listConditionPhotos(bookingId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSnapshot({ scope, attempt, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setSnapshot({ scope, attempt, error: bookingErrorMessage(error, "Foto kondisi belum bisa dimuat.") });
        }
      });
    return () => controller.abort();
  }, [bookingId, scope, attempt]);

  async function save(phase: ConditionPhase, angle: ConditionAngle, file: File) {
    if (bookingId === undefined) return;
    setSaves((count) => count + 1);
    try {
      const imageBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Foto tidak bisa dibaca."));
        reader.readAsDataURL(file);
      });
      const updated = await saveConditionPhoto(bookingId, phase, angle, imageBase64);
      setSnapshot((previous) => {
        if (!previous?.data || previous.scope !== scope || previous.attempt !== attempt) return previous;
        const otherPhotos = previous.data.photos.filter((photo) => photo.tipe_laporan !== phase || photo.angle !== angle);
        return { ...previous, data: { ...previous.data, photos: [...otherPhotos, updated] } };
      });
    } finally {
      setSaves((count) => count - 1);
    }
  }

  return {
    visible,
    photoList: current?.data,
    loadError: current?.error,
    saving: saves > 0,
    retry: () => setAttempt((value) => value + 1),
    save,
  };
}
