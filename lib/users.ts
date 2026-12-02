import { BACKEND_URL } from "./session";
import type { BookingStatus } from "./bookings";

export type UserRole = "HOST" | "GUEST" | "ADMIN";
export type VerificationStatus = "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";

export interface ReputationSummary {
  averageRating: number | null;
  reviewCount: number;
}

export interface UserReviewItem {
  id: number;
  booking_id: number;
  rating: number;
  testimoni: string;
  direction: "GUEST_TO_HOST" | "HOST_TO_GUEST";
  targetUserId: string;
  createdAt: string;
  reviewer: {
    id: string;
    name: string | null;
    image: string | null;
  };
  vehicle: {
    id: number;
    merk_model: string;
    foto_url: string;
  };
}

export interface PublicVehicleItem {
  id: number;
  host_id: string;
  merk_model: string;
  kategori: "MOBIL" | "MOTOR";
  harga_per_hari: number;
  foto_url: string;
  transmisi: "AUTOMATIC" | "MANUAL";
  kapasitas: number;
  lokasi: string;
  deskripsi: string | null;
  status_ketersediaan: string;
  averageRating: number | null;
  reviewCount: number;
}

export interface PublicRentalHistoryEntry {
  id: number;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status_booking: string;
  durationDays: number;
  vehicle: {
    id: number;
    merk_model: string;
    kategori: "MOBIL" | "MOTOR";
    foto_url: string;
    lokasi: string;
    host?: {
      id: string;
      name: string | null;
      image: string | null;
    };
  };
  guest?: {
    id: string;
    name: string | null;
    image: string | null;
  };
}

export interface PublicProfileData {
  user: {
    id: string;
    name: string | null;
    image: string | null;
    role: UserRole;
    verificationStatus: VerificationStatus;
    createdAt: string;
    reputation: ReputationSummary;
    stats: {
      totalAvailableVehicles: number;
      completedRentalsAsGuest: number;
      completedRentalsAsHost: number;
    };
  };
  vehicles: PublicVehicleItem[];
  rentalHistory: {
    asGuest: PublicRentalHistoryEntry[];
    asHost: PublicRentalHistoryEntry[];
  };
  reviews: UserReviewItem[];
}

export interface ProfileBookingItem {
  id: number;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status_booking: BookingStatus;
  durationDays: number;
  totalHarga: number;
  canReview: boolean;
  myReview: {
    id: number;
    reviewer_id: string;
    rating: number;
    testimoni: string;
    createdAt: string;
  } | null;
  payment: {
    status_pembayaran: string;
    jumlah_bayar: number;
  } | null;
  vehicle: {
    id: number;
    merk_model: string;
    foto_url?: string;
    harga_per_hari: number;
    lokasi: string;
    host?: {
      id: string;
      name: string | null;
      image: string | null;
      verificationStatus: VerificationStatus;
    };
  };
  guest?: {
    id: string;
    name: string | null;
    image: string | null;
    verificationStatus: VerificationStatus;
  };
}

export interface ProfileFleetItem {
  id: number;
  merk_model: string;
  kategori: "MOBIL" | "MOTOR";
  harga_per_hari: number;
  foto_url: string;
  transmisi: "AUTOMATIC" | "MANUAL";
  kapasitas: number;
  lokasi: string;
  status_ketersediaan: string;
  totalBookings: number;
  averageRating: number | null;
  reviewCount: number;
}

export interface PrivateProfileUser {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  image: string | null;
  role: UserRole;
  verificationStatus: VerificationStatus;
  createdAt: string;
  updatedAt: string;
  reputation: ReputationSummary;
  stats: {
    totalBookingsAsGuest: number;
    totalFleetVehicles: number;
    totalIncomingBookings: number;
    reviewsReceivedCount: number;
    reviewsGivenCount: number;
  };
}

export interface PrivateProfileData {
  profile: PrivateProfileUser;
  bookingsAsGuest: ProfileBookingItem[];
  fleet: ProfileFleetItem[];
  incomingBookings: ProfileBookingItem[];
  reviewsReceived: UserReviewItem[];
  reviewsGiven: UserReviewItem[];
}

export interface UpdateProfilePayload {
  name?: string;
  phone?: string | null;
  image?: string | null;
}

export const roleLabels: Record<UserRole, string> = {
  HOST: "Pemilik Kendaraan (Host)",
  GUEST: "Penyewa (Guest)",
  ADMIN: "Administrator",
};

export const verificationLabels: Record<VerificationStatus, string> = {
  VERIFIED: "Terverifikasi",
  PENDING: "Menunggu verifikasi",
  REJECTED: "Verifikasi ditolak",
  UNVERIFIED: "Belum terverifikasi",
};

export const verificationTones: Record<VerificationStatus, string> = {
  VERIFIED: "bg-[#EBF4EE] text-[#2D624C]",
  PENDING: "bg-[#FCF2DF] text-[#80521B]",
  REJECTED: "bg-[#FBEDEA] text-[#A33D36]",
  UNVERIFIED: "bg-[#EBEEEA] text-[#465454]",
};

export class UserApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string[] | undefined>
  ) {
    super(message);
  }
}

export async function getMyProfile(signal?: AbortSignal): Promise<PrivateProfileData> {
  const response = await fetch(`${BACKEND_URL}/api/users/profile`, {
    credentials: "include",
    cache: "no-store",
    signal,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success || !data.profile) {
    throw new UserApiError(
      response.status,
      data?.message || "Gagal memuat data profil pengguna."
    );
  }

  return {
    profile: data.profile,
    bookingsAsGuest: Array.isArray(data.bookingsAsGuest) ? data.bookingsAsGuest : [],
    fleet: Array.isArray(data.fleet) ? data.fleet : [],
    incomingBookings: Array.isArray(data.incomingBookings) ? data.incomingBookings : [],
    reviewsReceived: Array.isArray(data.reviewsReceived) ? data.reviewsReceived : [],
    reviewsGiven: Array.isArray(data.reviewsGiven) ? data.reviewsGiven : [],
  };
}

export async function updateMyProfile(
  payload: UpdateProfilePayload
): Promise<PrivateProfileUser> {
  const response = await fetch(`${BACKEND_URL}/api/users/profile`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success || !data.user) {
    throw new UserApiError(
      response.status,
      data?.message || "Gagal memperbarui profil.",
      data?.errors
    );
  }

  return data.user;
}
