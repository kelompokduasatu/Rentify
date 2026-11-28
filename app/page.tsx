"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { bookingReturnPath } from "@/lib/bookings";
import { signIn } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setLoading(true);
    try {
      await signIn(String(form.get("email")).trim(), String(form.get("password")));
      router.replace(bookingReturnPath(new URLSearchParams(window.location.search).get("next")));
    } catch (error) {
      setError(error instanceof TypeError
        ? "Layanan login tidak dapat dihubungi. Coba lagi sebentar."
        : error instanceof Error ? error.message : "Login gagal. Silakan coba lagi.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-16">
        <div className="grid overflow-hidden rounded-2xl border border-[#EBEEEA] bg-white shadow-sm lg:grid-cols-[5fr_7fr]">
          <aside className="hidden flex-col justify-center gap-5 bg-[#0F5B5B] p-10 text-white lg:flex">
            <p className="text-3xl font-bold leading-tight">Kendaraan untuk perjalanan berikutnya.</p>
            <p className="text-sm leading-relaxed text-white/90">
              Sewa kendaraan langsung dari pemiliknya.
            </p>
            <Image src="/yaris.webp" alt="" unoptimized width={420} height={235} className="h-auto w-full object-contain" />
          </aside>
          <div className="mx-auto w-full max-w-lg p-6 sm:p-12">
            <h1 className="text-3xl font-bold tracking-tight">Masuk ke Rentify</h1>
            <p className="mt-2 text-sm text-[#465454]">Gunakan email yang terdaftar di akunmu.</p>
            <form onSubmit={handleLogin} className="mt-6 space-y-4" aria-busy={loading}>
              {error && <p role="alert" className="rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
              <Input label="Email" name="email" type="email" autoComplete="username" required disabled={loading} />
              <Input
                label="Kata sandi"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                disabled={loading}
                className="pr-24"
                rightIcon={
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="min-h-10 rounded px-1 text-xs font-semibold text-[#0F5B5B] focus-visible:outline-2">
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                }
              />
              <Button type="submit" className="w-full" isLoading={loading}>Masuk</Button>
            </form>
            <p className="mt-5 text-center text-sm text-[#465454]">
              Belum punya akun? <Link href="/register" className="font-semibold text-[#0F5B5B] hover:underline">Daftar</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
