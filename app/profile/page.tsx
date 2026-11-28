"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";

interface UserSession {
  id: string;
  name: string | null;
  email: string | null;
  role: "HOST" | "GUEST" | "ADMIN";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
  image?: string | null;
}

export default function ProfilePage() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;

    async function loadProfile() {
      try {
        const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
          credentials: "include",
        });
        if (!ignore && res.ok) {
          const data = await res.json();
          if (data.success && data.user) {
            setUser(data.user);
          }
        }
      } catch {
        // Biarkan null jika belum login / backend offline
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-stone-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#135d54]">
            ACCOUNT &amp; FLEET
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900">
            Profil Pengguna
          </h1>
        </div>

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-white rounded-2xl p-8 border border-stone-200 text-sm text-stone-600"
          >
            Memuat profil akun...
          </div>
        ) : !user ? (
          <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center">
            <h2 className="text-lg font-bold text-stone-900">
              Anda Belum Login
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Silakan login terlebih dahulu untuk melihat profil dan mengelola armada kendaraan Anda.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm font-semibold transition-colors"
              >
                Ke Halaman Login
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <section className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-stone-900">
                    {user.name ?? "Pengguna Rentify"}
                  </h2>
                  <p className="text-sm text-stone-600">{user.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-stone-100 text-stone-800 text-xs font-semibold">
                    Peran: {user.role}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      user.verificationStatus === "VERIFIED"
                        ? "bg-[#e6f0ee] text-[#135d54]"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {user.verificationStatus}
                  </span>
                </div>
              </div>
            </section>

            {(user.role === "HOST" || user.role === "ADMIN") && (
              <section className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">
                    Manajemen Armada Host
                  </h2>
                  <p className="mt-1 text-sm text-stone-600">
                    Unggah kendaraan baru atau kelola daftar kendaraan yang sedang Anda sewakan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/host/vehicles"
                    className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-[#135d54] text-[#135d54] hover:bg-[#e6f0ee]/50 text-sm font-semibold transition-colors"
                  >
                    Lihat Armada Saya
                  </Link>
                  <Link
                    href="/host/vehicles/new"
                    className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm font-semibold transition-colors"
                  >
                    + Unggah Kendaraan
                  </Link>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
