import { BACKEND_URL } from "./session";

export const availabilityLabels = {
  AVAILABLE: "Tersedia",
  UNAVAILABLE: "Tidak tersedia",
  MAINTENANCE: "Dalam perawatan",
} as const;

export type Availability = keyof typeof availabilityLabels;

export function isAvailability(value: string): value is Availability {
  return Object.hasOwn(availabilityLabels, value);
}

export interface FleetVehicle {
  id: number;
  host_id: string;
  merk_model: string;
  lokasi: string;
  harga_per_hari: number;
  status_ketersediaan: string;
}

export type VehicleUpdate = {
  harga_per_hari?: number;
  status_ketersediaan?: Availability;
};

export class FleetError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function vehicleRequest(id: number, init?: RequestInit): Promise<FleetVehicle> {
  const response = await fetch(`${BACKEND_URL}/api/vehicles/${id}`, {
    credentials: "include",
    cache: "no-store",
    ...init,
  });
  const data: {
    success?: boolean;
    vehicle?: FleetVehicle;
    message?: string;
    errors?: Record<string, string[]>;
  } | null = await response.json().catch(() => null);

  if (!response.ok || !data?.success || !data.vehicle) {
    const fields = Object.values(data?.errors ?? {}).flat();
    throw new FleetError(response.status, fields[0] ?? data?.message ?? "Data kendaraan belum dapat diproses.");
  }

  return data.vehicle;
}

export function readFleetVehicle(id: number, signal?: AbortSignal) {
  return vehicleRequest(id, { signal });
}

export function updateFleetVehicle(id: number, fields: VehicleUpdate) {
  return vehicleRequest(id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
}
