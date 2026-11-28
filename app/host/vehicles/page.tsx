"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import FleetAccessMessage from "@/components/FleetAccessMessage";
import VehiclePhoto from "@/components/VehiclePhoto";
import { vehiclePhotoUrl } from "@/lib/vehicle-photo-url";
import Navbar from "@/components/Navbar";
import { availabilityLabels, isAvailability } from "@/lib/fleet-vehicles";

import { BACKEND_URL, canManageFleet, readSession, type SessionUser } from "@/lib/session";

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

export default function HostFleetPage() {
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadSessionAndFleet() {
      try {
        const user = await readSession(signal);
        if (signal.aborted) return;
        setCurrentUser(user);
        if (!canManageFleet(user)) return;

        const fleetRes = await fetch(`${BACKEND_URL}/api/vehicles/my-fleet`, {
          credentials: "include",
          cache: "no-store",
          signal,
        });
        if (signal.aborted) return;
        if (fleetRes.status === 401) {
          setCurrentUser(null);
          return;
        }

        const fleetData = (await fleetRes.json()) as {
          success?: boolean;
          message?: string;
          vehicles?: VehicleItem[];
        };
        if (signal.aborted) return;

        if (!fleetRes.ok || !fleetData.success) {
          setErrorMessage(
            fleetData.message ?? "Gagal memuat daftar armada Anda."
          );
          return;
        }

        setVehicles(fleetData.vehicles ?? []);
      } catch {
        if (!signal.aborted) {
          setErrorMessage("Armada belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.");
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadSessionAndFleet();

    return () => controller.abort();
  }, []);

  const isAuthorizedHost = canManageFleet(currentUser);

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

          {!loading && isAuthorizedHost && (
            <Link
              href="/host/vehicles/new"
              className="inline-flex items-center justify-center min-h-12 px-5 py-3 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm font-semibold transition-colors self-start"
            >
              + Unggah Kendaraan Baru
            </Link>
          )}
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

        {!loading && !errorMessage && !isAuthorizedHost && (
          <FleetAccessMessage user={currentUser} />
        )}

        {/* Error / Unauthorized Role State */}
        {!loading && errorMessage && (
          <div
            role="alert"
            className="mb-6 p-5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <p>{errorMessage}</p>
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
                <div className="relative border-b border-stone-200">
                  <VehiclePhoto src={vehiclePhotoUrl(v.foto_url)} name={v.merk_model} />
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
