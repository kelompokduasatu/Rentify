import "server-only";
import type { PublicProfileData } from "./users";

const publicBackend = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";
const backend = process.env.RENTIFY_BACKEND_URL ?? publicBackend;

export async function getPublicProfile(id: string): Promise<PublicProfileData | null> {
  const trimmed = id.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) {
    return null;
  }

  const response = await fetch(
    new URL(`/api/users/${encodeURIComponent(trimmed)}/public`, backend),
    {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }
  );

  if (response.status === 404 || response.status === 400) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Profil pengguna tidak dapat dimuat.");
  }

  const data: Partial<PublicProfileData> & { success?: boolean } =
    await response.json();

  if (!data.success || !data.user) {
    throw new Error("Profil pengguna tidak dapat dimuat.");
  }

  return {
    user: data.user,
    vehicles: Array.isArray(data.vehicles) ? data.vehicles : [],
    rentalHistory: data.rentalHistory ?? { asGuest: [], asHost: [] },
    reviews: Array.isArray(data.reviews) ? data.reviews : [],
  };
}
