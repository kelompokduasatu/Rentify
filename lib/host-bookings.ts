import { bookingLabels, type BookingStatus, type BookingStatusUpdate } from "./bookings";

export function hostStatusFilter(value: string | string[] | undefined) {
  return typeof value === "string" && Object.hasOwn(bookingLabels, value)
    ? value as BookingStatus
    : undefined;
}

export const hostActions: Record<BookingStatusUpdate, { label: string; prompt: string }> = {
  ONGOING: { label: "Mulai sewa", prompt: "Konfirmasi bahwa kendaraan sudah diserahkan kepada penyewa." },
  COMPLETED: { label: "Selesaikan sewa", prompt: "Konfirmasi bahwa kendaraan sudah dikembalikan." },
  CANCELLED: { label: "Batalkan pesanan", prompt: "Pembatalan akan melepaskan jadwal kendaraan ini." },
};

export function actionsForHost(status: BookingStatus): BookingStatusUpdate[] {
  switch (status) {
    case "PENDING": return ["CANCELLED"];
    case "CONFIRMED": return ["ONGOING", "CANCELLED"];
    case "ONGOING": return ["COMPLETED"];
    default: return [];
  }
}

export function hostDashboardHref(id?: number, status?: BookingStatus) {
  const path = id === undefined ? "/host/dashboard" : `/host/dashboard/${id}`;
  return status ? `${path}?status=${status}` : path;
}
