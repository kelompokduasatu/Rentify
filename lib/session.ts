export const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  role: "GUEST" | "HOST" | "ADMIN";
  verificationStatus?: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
}

export function canManageFleet(user: SessionUser | null) {
  return user?.verificationStatus === "VERIFIED" &&
    (user.role === "HOST" || user.role === "ADMIN");
}

export async function readSession(signal?: AbortSignal): Promise<SessionUser | null> {
  const response = await fetch(`${BACKEND_URL}/api/auth/me`, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Sesi akun tidak dapat diperiksa.");
  const data: { success?: boolean; user?: SessionUser } = await response.json();
  if (!data.success || !data.user?.id) {
    throw new Error("Sesi akun tidak dapat diperiksa.");
  }
  return data.user;
}

async function submitAuthAction(action: "callback/credentials" | "signout", fields = {}) {
  const csrfResponse = await fetch(`${BACKEND_URL}/api/auth/csrf`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!csrfResponse.ok) throw new Error("Layanan akun belum tersedia.");
  const { csrfToken }: { csrfToken?: string } = await csrfResponse.json();
  if (!csrfToken) throw new Error("Layanan akun belum tersedia.");

  return fetch(`${BACKEND_URL}/api/auth/${action}`, {
    method: "POST",
    headers: { "X-Auth-Return-Redirect": "1" },
    credentials: "include",
    redirect: "manual",
    body: new URLSearchParams({ csrfToken, ...fields }),
  });
}

export async function signIn(email: string, password: string) {
  const response = await submitAuthAction("callback/credentials", { email, password });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Login gagal. Silakan coba lagi.");
  }

  const { url }: { url?: string } = await response.json();
  const error = url ? new URL(url, BACKEND_URL).searchParams.get("error") : null;
  if (error === "CredentialsSignin") throw new Error("Email atau kata sandi salah.");
  if (!url || error) throw new Error("Login gagal. Silakan coba lagi.");

  if (!await readSession()) throw new Error("Email atau kata sandi salah.");
}

export async function signOut() {
  const response = await submitAuthAction("signout");
  if ((!response.ok && response.type !== "opaqueredirect") || await readSession()) {
    throw new Error("Gagal keluar. Silakan coba lagi.");
  }
}
