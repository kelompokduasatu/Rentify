import { BACKEND_URL } from "./session";

export type BookingStatus = "PENDING" | "CONFIRMED" | "ONGOING" | "COMPLETED" | "CANCELLED";
export type BookingStatusUpdate = "ONGOING" | "COMPLETED" | "CANCELLED";
export type PaymentMethod = "VIRTUAL_ACCOUNT" | "E_WALLET" | "BANK_TRANSFER";
export type ConditionPhase = "CHECK_IN" | "CHECK_OUT";
export const conditionPhotoAngles = ["FRONT", "REAR", "LEFT", "RIGHT", "INTERIOR"] as const;
export type ConditionAngle = (typeof conditionPhotoAngles)[number];

export interface ConditionPhoto {
  tipe_laporan: ConditionPhase;
  angle: ConditionAngle;
  updatedAt: string;
}

type DamageFinding = {
  area: string;
  type: "SCRATCH" | "DENT" | "CRACK" | "BROKEN_PART" | "OTHER";
  evidence: string;
};

export type ConditionComparison = { angle: ConditionAngle; summary: string } & (
  | { status: "POSSIBLE_NEW_DAMAGE"; findings: DamageFinding[] }
  | { status: "NO_VISIBLE_CHANGE"; findings: [] }
  | { status: "INSUFFICIENT_EVIDENCE"; findings: []; reason: "POOR_IMAGE_QUALITY" | "VIEW_MISMATCH" | "INSUFFICIENT_OVERLAP" | "AMBIGUOUS_CHANGE" }
);

export interface ConditionPhotoList {
  photos: ConditionPhoto[];
  comparisonAvailable?: boolean;
}

export interface Review {
  id: number;
  rating: number;
  testimoni: string;
}

export interface Booking {
  id: number;
  guest_id: string;
  vehicle_id: number;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status_booking: BookingStatus;
  durationDays: number;
  totalHarga: number;
  vehicle: { id: number; host_id: string; merk_model: string; lokasi: string };
  guest?: { id: string; name: string | null };
  reviews?: (Review & { reviewer_id: string })[];
  payment: { status_pembayaran: "PAID" | "FAILED" } | null;
}

export const bookingLabels: Record<BookingStatus, string> = {
  PENDING: "Menunggu pembayaran",
  CONFIRMED: "Terkonfirmasi",
  ONGOING: "Sedang berlangsung",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export class BookingError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function bookingRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BACKEND_URL}${path}`, {
    credentials: "include",
    cache: "no-store",
    ...init,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    throw new BookingError(response.status, data?.message || "Permintaan belum berhasil. Coba lagi.");
  }
  return data;
}

function json(method: "POST" | "PATCH" | "PUT", body: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export async function listBookings(signal?: AbortSignal, role: "guest" | "host" = "guest") {
  const data = await bookingRequest<{ bookings: Booking[] }>(`/api/bookings?role=${role}`, { signal });
  return data.bookings;
}

export async function getBooking(id: number, signal?: AbortSignal) {
  const data = await bookingRequest<{ booking: Booking }>(`/api/bookings/${id}`, { signal });
  return data.booking;
}

export function listConditionPhotos(id: number, signal: AbortSignal) {
  return bookingRequest<ConditionPhotoList>(
    `/api/bookings/${id}/condition-photos`, { signal },
  );
}

export async function compareConditionPhotos(id: number, angle: ConditionAngle, signal: AbortSignal) {
  const data = await bookingRequest<{ comparison: ConditionComparison }>(
    `/api/bookings/${id}/condition-photos/compare/${angle}`, { ...json("POST", {}), signal },
  );
  return data.comparison;
}

export async function saveConditionPhoto(id: number, phase: ConditionPhase, angle: ConditionAngle, imageBase64: string) {
  const data = await bookingRequest<{ photo: ConditionPhoto }>(
    `/api/bookings/${id}/condition-photos/${phase}/${angle}`, json("PUT", { imageBase64 }),
  );
  return data.photo;
}

export function conditionPhotoSrc(id: number, photo: ConditionPhoto) {
  const query = new URLSearchParams({ updated: photo.updatedAt });
  return `${BACKEND_URL}/api/bookings/${id}/condition-photos/${photo.tipe_laporan}/${photo.angle}?${query}`;
}

export async function createBooking(vehicleId: number, start: string, end: string) {
  const data = await bookingRequest<{ booking: Booking }>("/api/bookings", json("POST", {
    vehicle_id: vehicleId,
    tanggal_mulai: start,
    tanggal_selesai: end,
  }));
  return data.booking;
}

export async function simulatePayment(id: number, method: PaymentMethod, outcome: "PAID" | "FAILED") {
  const data = await bookingRequest<{ booking: Pick<Booking, "status_booking" | "totalHarga" | "durationDays">; payment: Booking["payment"] }>("/api/payments/simulate", json("POST", {
    booking_id: id,
    metode_pembayaran: method,
    outcome,
  }));
  return data;
}

export async function updateBookingStatus(id: number, status: BookingStatusUpdate) {
  const data = await bookingRequest<{ booking: Booking }>(
    `/api/bookings/${id}/status`,
    json("PATCH", { status_booking: status }),
  );
  return data.booking;
}

export function cancelBooking(id: number) {
  return updateBookingStatus(id, "CANCELLED");
}

export async function createReview(bookingId: number, rating: number, testimoni: string) {
  const data = await bookingRequest<{ review: Review }>("/api/reviews",
    json("POST", { booking_id: bookingId, rating, testimoni }));
  return data.review;
}

export function bookingErrorMessage(error: unknown, fallback: string) {
  return error instanceof BookingError ? error.message : fallback;
}

export function loginHref(next: string) {
  return `/?${new URLSearchParams({ next })}`;
}

export function bookingReturnPath(value: string | null) {
  if (!value || !/^\/(?:vehicles\/[1-9]\d*|bookings(?:\/[1-9]\d*)?|host\/dashboard(?:\/[1-9]\d*)?|host\/vehicles\/[1-9]\d*\/edit)(?:\?|$)/.test(value)) return "/profile";
  const url = new URL(value, "https://rentify.invalid");
  return url.origin === "https://rentify.invalid" ? url.pathname + url.search : "/profile";
}
