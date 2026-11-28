"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { availabilityLabels, isAvailability } from "@/lib/fleet-vehicles";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";

export interface VehicleItem {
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
  createdAt: string;
}

interface UserSession {
  id: string;
  name: string | null;
  email: string | null;
  role: "HOST" | "GUEST" | "ADMIN";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
}

export default function HostFleetPage() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function loadSessionAndFleet() {
      setLoading(true);
      setErrorMessage(null);

      try {
        const meRes = await fetch(`${BACKEND_URL}/api/auth/me`, {
          credentials: "include",
        });

        if (ignore) return;

        if (!meRes.ok) {
          setCurrentUser(null);
          setLoading(false);
          return;
        }

        const meData = await meRes.json();
        if (!meData.success || !meData.user) {
          setCurrentUser(null);
          setLoading(false);
          return;
        }

        setCurrentUser(meData.user);

        const fleetRes = await fetch(`${BACKEND_URL}/api/vehicles/my-fleet`, {
          credentials: "include",
        });

        if (ignore) return;

        const fleetData = (await fleetRes.json()) as {
          success?: boolean;
          message?: string;
          vehicles?: VehicleItem[];
        };

        if (!fleetRes.ok || !fleetData.success) {
          setErrorMessage(
            fleetData.message ?? "Gagal memuat daftar armada Anda."
          );
          return;
        }

        setVehicles(fleetData.vehicles ?? []);
      } catch (err: unknown) {
        if (!ignore) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : `Gagal terhubung ke server backend di ${BACKEND_URL}`
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadSessionAndFleet();

    return () => {
      ignore = true;
    };
  }, []);

  const isAuthorizedHost =
    currentUser &&
    (currentUser.role === "HOST" || currentUser.role === "ADMIN") &&
    currentUser.verificationStatus === "VERIFIED";

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-stone-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#135d54]">
              HOST DASHBOARD
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900">
              Inventaris Armada Saya
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              Kelola seluruh unit kendaraan yang Anda daftarkan di platform Rentify.
            </p>
          </div>

          <Link
            href="/host/vehicles/new"
            className="inline-flex items-center justify-center min-h-12 px-5 py-3 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm font-semibold transition-colors self-start"
          >
            + Unggah Kendaraan Baru
          </Link>
        </div>

        {/* Loading State */}
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="bg-white rounded-2xl p-8 text-center border border-stone-200 text-sm text-stone-600"
          >
            Memuat data armada Anda...
          </div>
        )}

        {/* Unauthenticated State */}
        {!loading && !currentUser && (
          <div
            role="alert"
            className="bg-white rounded-2xl p-8 border border-stone-200 text-center max-w-xl mx-auto"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Silakan Login sebagai Host
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Untuk melihat dan mengelola armada yang Anda sewakan, silakan login
              menggunakan akun Host yang telah terverifikasi (contoh:{" "}
              <code>host@rentify.test</code>).
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm font-semibold transition-colors"
              >
                Ke Halaman Login
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-sm font-semibold text-stone-700 transition-colors"
              >
                Daftar Akun Baru
              </Link>
            </div>
          </div>
        )}

        {/* Error / Unauthorized Role State */}
        {!loading && currentUser && errorMessage && (
          <div
            role="alert"
            className="mb-6 p-5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <p className="font-semibold">
              <span role="img" aria-label="Error">
                ❌
              </span>{" "}
              {errorMessage}
            </p>
            {!isAuthorizedHost && (
              <p className="mt-1 text-xs sm:text-sm">
                Akun aktif saat ini: <strong>{currentUser.email}</strong> (Peran:{" "}
                <code>{currentUser.role}</code>, Status:{" "}
                <code>{currentUser.verificationStatus}</code>).
              </p>
            )}
          </div>
        )}

        {/* Empty Fleet State */}
        {!loading && isAuthorizedHost && !errorMessage && vehicles.length === 0 && (
          <div className="bg-white rounded-2xl p-10 border border-stone-200 text-center max-w-xl mx-auto">
            <h2 className="text-lg font-bold text-stone-900">
              Belum Ada Kendaraan Terdaftar
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Anda belum mengunggah unit mobil atau motor untuk disewakan. Mulai
              publikasikan kendaraan pertama Anda sekarang!
            </p>
            <Link
              href="/host/vehicles/new"
              className="mt-5 inline-flex items-center justify-center min-h-12 px-6 py-3 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm font-semibold transition-colors"
            >
              + Unggah Kendaraan Pertama
            </Link>
          </div>
        )}

        {/* Fleet Grid */}
        {!loading && isAuthorizedHost && vehicles.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {vehicles.map((v) => (
              <article
                key={v.id}
                className="bg-white rounded-2xl overflow-hidden shadow-sm border border-stone-200/90 flex flex-col"
              >
                {/* Vehicle Photo */}
                <div className="relative h-48 bg-stone-100 border-b border-stone-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v.foto_url}
                    alt={v.merk_model}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-stone-900/80 text-white text-xs font-semibold">
                      {v.kategori}
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-white/95 text-stone-800 text-xs font-semibold shadow-xs">
                      {v.transmisi === "AUTOMATIC" ? "Matic" : "Manual"}
                    </span>
                  </div>
                  <div className="absolute top-3 right-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        v.status_ketersediaan === "AVAILABLE"
                          ? "bg-[#e6f0ee] text-[#135d54] border border-[#135d54]/30"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {isAvailability(v.status_ketersediaan) ? availabilityLabels[v.status_ketersediaan] : "Status belum dikenal"}
                    </span>
                  </div>
                </div>

                {/* Vehicle Specs */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-lg font-bold text-stone-900">
                        {v.merk_model}
                      </h2>
                    </div>

                    <p className="mt-1 text-xs font-medium text-stone-500">
                      📍 {v.lokasi} &bull; 👥 {v.kapasitas} Kursi
                    </p>

                    {v.deskripsi && (
                      <p className="mt-3 text-xs text-stone-600 line-clamp-3">
                        {v.deskripsi}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between">
                    <div>
                      <span className="block text-[11px] uppercase tracking-wider text-stone-400">
                        Tarif Sewa
                      </span>
                      <span className="text-base font-bold text-[#135d54]">
                        Rp {v.harga_per_hari.toLocaleString("id-ID")}
                        <span className="text-xs font-normal text-stone-500">
                          {" "}
                          / hari
                        </span>
                      </span>
                    </div>
                    <Link
                      href={`/host/vehicles/${v.id}/edit`}
                      aria-label={`Edit ${v.merk_model} #${v.id}`}
                      className="inline-flex min-h-11 items-center rounded-lg border border-[#0F5B5B] px-3 text-sm font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF] focus-visible:outline-2 focus-visible:outline-[#0F5B5B]"
                    >
                      Edit
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
