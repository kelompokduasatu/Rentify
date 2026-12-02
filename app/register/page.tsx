"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import FaceLivenessStep, {
  type LivenessChallengeType,
  type LivenessCompletionPayload,
} from "@/components/FaceLivenessStep";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { BACKEND_URL } from "@/lib/session";

interface RegisterPayload {
  name: string;
  email: string;
  phone?: string;
  role: "HOST" | "GUEST";
  password: string;
}

interface RegisterResponse {
  success?: boolean;
  message?: string;
  errors?: Record<string, string[]>;
  livenessToken?: string;
  sessionId?: string;
  challenges?: LivenessChallengeType[];
}

async function postRegistrationStep(path: string, payload: object): Promise<RegisterResponse> {
  const response = await fetch(`${BACKEND_URL}/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  const data: RegisterResponse = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) {
    const fieldMessage = Object.values(data.errors ?? {}).flat()[0];
    throw new Error(fieldMessage ?? data.message ?? "Pendaftaran belum berhasil. Coba lagi.");
  }
  return data;
}

export default function RegisterPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<RegisterPayload | null>(null);
  const [livenessSession, setLivenessSession] = useState<{
    sessionId: string;
    challenges: LivenessChallengeType[];
  } | null>(null);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    setError("");
    if (password !== form.get("confirmPassword")) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    const payload: RegisterPayload = {
      name: String(form.get("name")).trim(),
      email: String(form.get("email")).trim().toLowerCase(),
      phone: String(form.get("phone")).trim() || undefined,
      role: form.get("role") === "HOST" ? "HOST" : "GUEST",
      password,
    };

    setLoading(true);
    try {
      await postRegistrationStep("validate-register", payload);
      const { sessionId, challenges } = await postRegistrationStep("liveness-session", {});
      if (!sessionId || !challenges?.length) {
        throw new Error("Gagal membuat sesi verifikasi wajah.");
      }
      setPendingPayload(payload);
      setLivenessSession({ sessionId, challenges });
    } catch (error) {
      setError(error instanceof TypeError
        ? "Layanan pendaftaran tidak dapat dihubungi. Coba lagi sebentar."
        : error instanceof Error ? error.message : "Pendaftaran gagal. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLivenessComplete(livenessPayload: LivenessCompletionPayload) {
    if (!pendingPayload) return;
    setLoading(true);
    setError("");
    try {
      const { livenessToken } = await postRegistrationStep(
        "verify-liveness",
        livenessPayload
      );
      if (!livenessToken) throw new Error("Verifikasi wajah gagal. Coba lagi.");
      await postRegistrationStep("register", { ...pendingPayload, livenessToken });
      setLivenessSession(null);
      setPendingPayload(null);
      setRegistered(true);
    } catch (error) {
      setLivenessSession(null);
      setError(error instanceof TypeError
        ? "Layanan pendaftaran tidak dapat dihubungi. Coba lagi sebentar."
        : error instanceof Error ? error.message : "Verifikasi wajah gagal. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-16">
        <div className="grid overflow-hidden rounded-2xl border border-[#EBEEEA] bg-white shadow-sm lg:grid-cols-[5fr_7fr]">
          <aside className="hidden flex-col justify-center gap-5 bg-[#E8F2EF] p-10 text-[#0F5B5B] lg:flex">
            <p className="text-3xl font-bold leading-tight">Sewa kendaraan atau daftarkan kendaraanmu.</p>
            <Image src="/hrv.webp" alt="" unoptimized width={420} height={235} className="h-auto w-full object-contain" />
          </aside>
          <div className="mx-auto w-full max-w-lg p-6 sm:p-12">
            <h1 className="text-3xl font-bold tracking-tight">Daftar di Rentify</h1>
            {registered ? (
              <div className="mt-6 space-y-4">
                <p role="status" className="rounded-lg bg-[#EBF4EE] p-3 text-sm text-[#2D624C]">
                  Akun berhasil dibuat. Masuk dengan email dan kata sandi yang baru kamu daftarkan.
                </p>
                <Link href="/" className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#0F5B5B] px-4 font-semibold text-white hover:bg-[#094444]">
                  Masuk ke Rentify
                </Link>
              </div>
            ) : livenessSession ? (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-[#465454]">
                  Lakukan pemindaian wajah singkat untuk memverifikasi bahwa kamu adalah pengguna asli.
                </p>
                {error && <p role="alert" className="rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
                <FaceLivenessStep
                  sessionId={livenessSession.sessionId}
                  challenges={livenessSession.challenges}
                  onComplete={handleLivenessComplete}
                  onError={(msg) => {
                    setLivenessSession(null);
                    setError(msg);
                  }}
                  onCancel={() => {
                    setLivenessSession(null);
                    setError("");
                  }}
                />
              </div>
            ) : (
              <>
                <form onSubmit={handleRegister} className="mt-6 space-y-4" aria-busy={loading}>
                  {error && <p role="alert" className="rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
                  <fieldset disabled={loading} className="space-y-4">
                    <label className="flex flex-col gap-1.5 text-sm font-medium">
                      Tipe akun
                      <select name="role" className="h-12 rounded-lg border border-[#84928D] bg-white px-4 text-base focus-visible:outline-[#0F5B5B]">
                        <option value="GUEST">Penyewa</option>
                        <option value="HOST">Pemilik kendaraan</option>
                      </select>
                    </label>
                    <Input label="Nama lengkap" name="name" autoComplete="name" minLength={2} maxLength={100} required />
                    <Input label="Email" name="email" type="email" autoComplete="email" required />
                    <Input label="Nomor telepon (opsional)" name="phone" type="tel" autoComplete="tel" minLength={8} maxLength={20} />
                    <Input label="Kata sandi" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} helperText="Gunakan 8–72 karakter." required />
                    <Input label="Konfirmasi kata sandi" name="confirmPassword" type="password" autoComplete="new-password" required />
                    <label className="flex items-start gap-3 text-sm text-[#465454]">
                      <input type="checkbox" name="agreeTerms" className="mt-0.5 size-5 shrink-0 accent-[#0F5B5B]" required />
                      <span>Saya menyetujui Syarat dan Ketentuan serta Kebijakan Privasi.</span>
                    </label>
                  </fieldset>
                  <p id="registration-verification" className="rounded-lg bg-[#FCF2DF] p-3 text-sm text-[#80521B]">
                    Pendaftaran memerlukan verifikasi keaslian wajah singkat menggunakan kamera perangkat Anda.
                  </p>
                  <Button type="submit" className="w-full" isLoading={loading} aria-describedby="registration-verification">
                    Daftar
                  </Button>
                </form>
                <p className="mt-5 text-center text-sm text-[#465454]">
                  Sudah punya akun? <Link href="/" className="font-semibold text-[#0F5B5B] hover:underline">Masuk</Link>
                </p>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
