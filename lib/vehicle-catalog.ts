import "server-only";
import { vehiclePhotoUrl } from "./vehicle-photo-url";

const publicBackend = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";
const backend = process.env.RENTIFY_BACKEND_URL ?? publicBackend;

export interface Vehicle {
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
  host: {
    id?: string;
    name: string | null;
    image?: string | null;
    verificationStatus: string;
  };
}

export interface VehicleDetails extends Vehicle {
  host: {
    id?: string;
    name: string | null;
    image?: string | null;
    verificationStatus: string;
    createdAt?: string;
    totalVehicles?: number;
    averageRating?: number | null;
    reviewCount?: number;
  };
  reviews: {
    id: number;
    rating: number;
    testimoni: string;
    createdAt: string;
    reviewer: { id?: string; name: string | null; image?: string | null };
  }[];
  bookedDates: { tanggal_mulai: string; tanggal_selesai: string }[];
}

export type QueryParams = Record<string, string | string[] | undefined>;
const filterNames = ["search", "city", "kategori", "transmisi", "minPrice", "maxPrice", "minCapacity", "availableOnly", "sortBy"] as const;

export function vehicleFilters(params: QueryParams) {
  const query = new URLSearchParams();
  for (const key of filterNames) {
    const value = params[key];
    if (Array.isArray(value)) {
      for (const item of value) if (item.trim()) query.append(key, item.trim());
    } else if (value?.trim()) query.set(key, value.trim());
  }
  return query;
}

async function fetchVehicles(path: string) {
  return fetch(new URL(path, backend), {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}

export async function listVehicles(query: string): Promise<Vehicle[]> {
  const response = await fetchVehicles(`/api/vehicles?${query}`);
  if (response.status === 400) throw new RangeError("Periksa pilihan filter dan rentang harga, lalu coba lagi.");
  if (!response.ok) throw new Error("Katalog tidak dapat dimuat.");
  const data: { success: boolean; vehicles?: Vehicle[] } = await response.json();
  if (!data.success || !Array.isArray(data.vehicles)) throw new Error("Katalog tidak dapat dimuat.");
  return data.vehicles;
}

export async function getVehicle(id: string): Promise<VehicleDetails | null> {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) return null;
  const response = await fetchVehicles(`/api/vehicles/${id}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Detail kendaraan tidak dapat dimuat.");
  const data: { success: boolean; vehicle?: VehicleDetails } = await response.json();
  if (!data.success || !data.vehicle) throw new Error("Detail kendaraan tidak dapat dimuat.");
  return data.vehicle;
}

export function photoUrl(value: string) {
  return vehiclePhotoUrl(value);
}

export function vehicleSpecs(vehicle: Pick<Vehicle, "transmisi" | "kategori" | "kapasitas">) {
  const transmission = vehicle.transmisi === "AUTOMATIC" ? "Otomatis" : "Manual";
  const category = vehicle.kategori === "MOTOR" ? "Motor" : "Mobil";
  return `${category} · ${transmission} · ${vehicle.kapasitas} kursi`;
}
