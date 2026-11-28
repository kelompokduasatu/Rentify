"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";

type VehicleCategory = "MOBIL" | "MOTOR";
type TransmissionType = "AUTOMATIC" | "MANUAL";

interface UserSession {
  id: string;
  name: string | null;
  email: string | null;
  role: "HOST" | "GUEST" | "ADMIN";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
}

export interface VehicleFieldErrors {
  merk_model?: string[];
  kategori?: string[];
  harga_per_hari?: string[];
  foto_url?: string[];
  transmisi?: string[];
  kapasitas?: string[];
  lokasi?: string[];
  deskripsi?: string[];
}

const CITY_SUGGESTIONS = [
  "Yogyakarta",
  "Sleman",
  "Bantul",
  "Kulon Progo",
  "Gunungkidul",
  "Jakarta",
  "Bandung",
  "Surabaya",
  "Semarang",
  "Denpasar",
];

export default function NewVehiclePage() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [merkModel, setMerkModel] = useState("");
  const [kategori, setKategori] = useState<VehicleCategory>("MOBIL");
  const [transmisi, setTransmisi] = useState<TransmissionType>("AUTOMATIC");
  const [hargaPerHari, setHargaPerHari] = useState("");
  const [kapasitas, setKapasitas] = useState("5");
  const [lokasi, setLokasi] = useState("");
  const [fotoUrl, setFotoUrl] = useState("/hrv.webp");
  const [deskripsi, setDeskripsi] = useState("");

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<VehicleFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const formRef = useRef<HTMLFormElement>(null);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let ignore = false;

    async function fetchSession() {
      try {
        const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
          credentials: "include",
        });
        if (!ignore && res.ok) {
          const data = await res.json();
          if (data.success && data.user) {
            setCurrentUser(data.user);
          }
        }
      } catch {
        // Biarkan currentUser null jika gagal mengambil sesi
      } finally {
        if (!ignore) {
          setAuthChecking(false);
        }
      }
    }

    fetchSession();
    return () => {
      ignore = true;
      if (announceTimerRef.current) {
        clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const announcePolite = (text: string) => {
    if (announceTimerRef.current) {
      clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement("");
    announceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(text);
    }, 350);
  };

  const validateSingleField = (
    field: keyof VehicleFieldErrors,
    overrideValue?: string
  ): string[] | undefined => {
    switch (field) {
      case "merk_model": {
        const val = (overrideValue ?? merkModel).trim();
        if (!val) {
          return ["Masukkan merk dan model kendaraan (contoh: Toyota Avanza Veloz 2023)."];
        }
        if (val.length < 2) {
          return ["Merk dan model kendaraan minimal 2 karakter."];
        }
        if (val.length > 120) {
          return ["Merk dan model kendaraan maksimal 120 karakter."];
        }
        return undefined;
      }
      case "harga_per_hari": {
        const raw = (overrideValue ?? hargaPerHari).trim();
        if (!raw) {
          return ["Masukkan tarif sewa per hari dalam angka Rupiah (contoh: 350000)."];
        }
        if (!/^\d+$/.test(raw)) {
          return ["Tarif sewa harus berupa angka bulat positif tanpa titik atau koma (contoh: 350000)."];
        }
        const num = Number(raw);
        if (!Number.isInteger(num) || num <= 0) {
          return ["Tarif sewa per hari harus lebih dari Rp 0."];
        }
        return undefined;
      }
      case "kapasitas": {
        const raw = (overrideValue ?? kapasitas).trim();
        if (!raw) {
          return ["Masukkan kapasitas jumlah kursi penumpang (antara 1 sampai 50)."];
        }
        const num = Number(raw);
        if (!Number.isInteger(num) || num < 1 || num > 50) {
          return ["Kapasitas penumpang harus berupa angka bulat antara 1 sampai 50."];
        }
        return undefined;
      }
      case "lokasi": {
        const val = (overrideValue ?? lokasi).trim();
        if (!val) {
          return ["Masukkan nama kota operasional kendaraan (contoh: Yogyakarta)."];
        }
        if (val.length < 2) {
          return ["Nama kota/lokasi minimal 2 karakter."];
        }
        if (val.length > 100) {
          return ["Nama kota/lokasi maksimal 100 karakter."];
        }
        return undefined;
      }
      case "foto_url": {
        const val = (overrideValue ?? fotoUrl).trim();
        if (!val) {
          return ["Masukkan URL gambar (https://...) atau path publik lokal (contoh: /hrv.webp)."];
        }
        if (!val.startsWith("/") && !/^https?:\/\/.+/i.test(val)) {
          return ["Gunakan URL lengkap yang diawali http:// atau https://, atau path lokal yang diawali / (contoh: /hrv.webp)."];
        }
        return undefined;
      }
      case "deskripsi": {
        const val = (overrideValue ?? deskripsi).trim();
        if (val.length > 2000) {
          return ["Deskripsi kendaraan maksimal 2000 karakter."];
        }
        return undefined;
      }
      default:
        return undefined;
    }
  };

  const handleFieldBlur = (field: keyof VehicleFieldErrors) => {
    if (!touched[field]) return;
    const err = validateSingleField(field);
    setFieldErrors((prev) => ({ ...prev, [field]: err }));
    if (err?.[0]) {
      announcePolite(`Error: ${err[0]}`);
    }
  };

  const handleFieldInput = (
    field: keyof VehicleFieldErrors,
    nextValue: string
  ) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    if (fieldErrors[field]) {
      const stillErr = validateSingleField(field, nextValue);
      if (!stillErr) {
        setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
      }
    }
    if (errorMessage) {
      setErrorMessage(null);
    }
  };

  const buildDescribedBy = (
    hintId: string | undefined,
    errorId: string,
    hasError: boolean
  ): string | undefined => {
    const ids: string[] = [];
    if (hintId) ids.push(hintId);
    if (hasError) ids.push(errorId);
    return ids.length > 0 ? ids.join(" ") : undefined;
  };

  const validateAllAndFocusFirst = (): boolean => {
    const order: (keyof VehicleFieldErrors)[] = [
      "merk_model",
      "kategori",
      "transmisi",
      "harga_per_hari",
      "kapasitas",
      "lokasi",
      "foto_url",
      "deskripsi",
    ];
    const nextErrors: VehicleFieldErrors = {};
    let firstInvalidField: keyof VehicleFieldErrors | null = null;

    for (const field of order) {
      const err = validateSingleField(field);
      if (err && err.length > 0) {
        nextErrors[field] = err;
        if (!firstInvalidField) {
          firstInvalidField = field;
        }
      }
    }

    setFieldErrors(nextErrors);

    if (firstInvalidField) {
      const el = formRef.current?.querySelector<HTMLElement>(
        `#${firstInvalidField}`
      );
      el?.focus();
      const firstMsg = nextErrors[firstInvalidField]?.[0];
      if (firstMsg) {
        announcePolite(`Error: ${firstMsg}`);
      }
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!validateAllAndFocusFirst()) {
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/vehicles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          merk_model: merkModel.trim(),
          kategori,
          transmisi,
          harga_per_hari: Number(hargaPerHari.trim()),
          kapasitas: Number(kapasitas.trim()),
          lokasi: lokasi.trim(),
          foto_url: fotoUrl.trim(),
          deskripsi: deskripsi.trim() || null,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        errors?: VehicleFieldErrors;
      };

      if (!res.ok || !data.success) {
        if (data.errors) {
          setFieldErrors((prev) => ({ ...prev, ...data.errors }));
        }
        const msg =
          data.message ??
          "Gagal menyimpan kendaraan. Pastikan Anda login sebagai Host terverifikasi.";
        setErrorMessage(msg);
        announcePolite(`Error: ${msg}`);
        return;
      }

      const msg =
        data.message ?? "Kendaraan berhasil diunggah dan masuk ke database!";
      setSuccessMessage(msg);
      announcePolite(msg);

      setTimeout(() => {
        router.push("/host/vehicles");
      }, 1200);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : `Gagal terhubung ke server backend di ${BACKEND_URL}`;
      setErrorMessage(msg);
      announcePolite(`Error: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const formattedPrice =
    /^\d+$/.test(hargaPerHari.trim()) && Number(hargaPerHari.trim()) > 0
      ? `Rp ${Number(hargaPerHari.trim()).toLocaleString("id-ID")} / hari`
      : null;

  const isAuthorizedHost =
    currentUser &&
    (currentUser.role === "HOST" || currentUser.role === "ADMIN") &&
    currentUser.verificationStatus === "VERIFIED";

  const baseInputClass =
    "w-full min-h-12 px-3.5 py-3 bg-white border border-stone-400 rounded-lg text-base text-stone-900 placeholder:text-stone-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#135d54] focus:border-[#135d54] user-invalid:border-red-600 user-invalid:bg-red-50/30 transition-colors";

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-stone-900 flex flex-col">
      <Navbar />

      {/* Single polite live region for screen reader error & status announcements */}
      <div
        aria-live="polite"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
        {/* Top Breadcrumb & Action Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#135d54]">
              HOST FLEET MANAGEMENT
            </p>
            <h1
              id="upload-vehicle-heading"
              className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900"
            >
              Unggah Kendaraan Baru
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              Daftarkan unit mobil atau motor Anda agar langsung tampil di katalog sewa Rentify.
            </p>
          </div>

          <Link
            href="/host/vehicles"
            className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-sm font-medium text-stone-700 transition-colors self-start"
          >
            &larr; Lihat Armada Saya
          </Link>
        </div>

        {/* Host Verification / Session Status Banner */}
        {!authChecking && !currentUser && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-300 text-sm text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p className="font-semibold">
                <span role="img" aria-label="Warning">
                  ⚠️
                </span>{" "}
                Anda belum login sebagai Host
              </p>
              <p className="mt-0.5 text-xs sm:text-sm text-amber-800">
                Hanya pengguna dengan peran <strong>HOST</strong> berstatus{" "}
                <strong>VERIFIED</strong> yang dapat menyimpan kendaraan ke database.
                Gunakan akun demo <code>host@rentify.test</code> (password:{" "}
                <code>password123</code>) di halaman Login.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
            >
              Login Sekarang &rarr;
            </Link>
          </div>
        )}

        {!authChecking && currentUser && !isAuthorizedHost && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <p className="font-semibold">
              <span role="img" aria-label="Error">
                ❌
              </span>{" "}
              Akses Terbatas untuk Host Terverifikasi
            </p>
            <p className="mt-1 text-xs sm:text-sm">
              Anda saat ini login sebagai <strong>{currentUser.email}</strong>{" "}
              (Peran: <code>{currentUser.role}</code>, Status:{" "}
              <code>{currentUser.verificationStatus}</code>). Pengunggahan
              armada memerlukan akun dengan peran <code>HOST</code> dan status{" "}
              <code>VERIFIED</code>.
            </p>
          </div>
        )}

        {!authChecking && isAuthorizedHost && (
          <div className="mb-6 p-3.5 rounded-xl bg-[#e6f0ee] border border-[#135d54]/25 text-xs sm:text-sm text-[#135d54] flex items-center justify-between gap-3">
            <span>
              Login aktif sebagai Host terverifikasi:{" "}
              <strong>{currentUser.name ?? currentUser.email}</strong> (
              <code>{currentUser.verificationStatus}</code>)
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#135d54] text-white text-xs font-semibold">
              HOST VERIFIED
            </span>
          </div>
        )}

        {/* Form Card */}
        <section className="bg-white rounded-2xl p-6 sm:p-10 shadow-sm border border-stone-200/90">
          {/* Submission Alerts */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-xl bg-red-50 border border-red-300 text-sm text-red-800"
            >
              <span role="img" aria-label="Error">
                ❌
              </span>{" "}
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-6 p-4 rounded-xl bg-[#e6f0ee] border border-[#135d54]/40 text-sm text-[#135d54] flex items-center justify-between gap-3"
            >
              <span>
                <span role="img" aria-label="Success">
                  ✅
                </span>{" "}
                {successMessage}
              </span>
              <Link
                href="/host/vehicles"
                className="font-semibold underline whitespace-nowrap hover:text-[#0f4a43]"
              >
                Lihat Armada &rarr;
              </Link>
            </div>
          )}

          <form
            ref={formRef}
            method="POST"
            action={`${BACKEND_URL}/api/vehicles`}
            aria-labelledby="upload-vehicle-heading"
            onSubmit={handleSubmit}
            noValidate
            className="space-y-6"
          >
            {/* 1. Merk & Model */}
            <div>
              <label
                htmlFor="merk_model"
                className="block text-sm font-semibold text-stone-800 mb-1"
              >
                Merk &amp; Model Kendaraan <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <span
                id="merk_model-hint"
                className="block text-xs text-stone-500 mb-1.5"
              >
                Sertakan merk, tipe, dan tahun keluaran (2–120 karakter).
              </span>
              <input
                id="merk_model"
                name="merk_model"
                type="text"
                required
                minLength={2}
                maxLength={120}
                enterKeyHint="next"
                value={merkModel}
                onChange={(e) => {
                  setMerkModel(e.target.value);
                  handleFieldInput("merk_model", e.target.value);
                }}
                onBlur={() => handleFieldBlur("merk_model")}
                placeholder="Contoh: Toyota Avanza Veloz 2023 atau Honda PCX 160"
                aria-invalid={fieldErrors.merk_model?.length ? "true" : "false"}
                aria-describedby={buildDescribedBy(
                  "merk_model-hint",
                  "merk_model-error",
                  Boolean(fieldErrors.merk_model?.length)
                )}
                className={`${baseInputClass} ${
                  fieldErrors.merk_model?.length
                    ? "border-red-600 bg-red-50/30"
                    : ""
                }`}
              />
              {fieldErrors.merk_model?.[0] && (
                <p
                  id="merk_model-error"
                  className="mt-1.5 text-xs sm:text-sm text-red-700 font-medium"
                >
                  <span role="img" aria-label="Error">
                    ❌
                  </span>{" "}
                  {fieldErrors.merk_model[0]}
                </p>
              )}
            </div>

            {/* 2. Kategori & Transmisi (2-5 mutually exclusive choices as radio buttons inside fieldsets) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Kategori Fieldset */}
              <fieldset className="border border-stone-300 rounded-xl p-4">
                <legend className="px-1.5 text-sm font-semibold text-stone-800">
                  Kategori Kendaraan <span aria-hidden="true" className="text-red-600">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2.5 min-h-12 px-3 py-2 rounded-lg border border-stone-300 bg-stone-50/60 has-[:checked]:border-[#135d54] has-[:checked]:bg-[#e6f0ee]/60">
                    <input
                      id="kategori-mobil"
                      name="kategori"
                      type="radio"
                      value="MOBIL"
                      checked={kategori === "MOBIL"}
                      onChange={() => {
                        setKategori("MOBIL");
                        if (kapasitas === "2") setKapasitas("5");
                      }}
                      className="h-4 w-4 accent-[#135d54] cursor-pointer"
                    />
                    <label
                      htmlFor="kategori-mobil"
                      className="text-sm font-medium text-stone-800 cursor-pointer flex-1 py-1"
                    >
                      Mobil
                    </label>
                  </div>

                  <div className="flex items-center gap-2.5 min-h-12 px-3 py-2 rounded-lg border border-stone-300 bg-stone-50/60 has-[:checked]:border-[#135d54] has-[:checked]:bg-[#e6f0ee]/60">
                    <input
                      id="kategori-motor"
                      name="kategori"
                      type="radio"
                      value="MOTOR"
                      checked={kategori === "MOTOR"}
                      onChange={() => {
                        setKategori("MOTOR");
                        setKapasitas("2");
                      }}
                      className="h-4 w-4 accent-[#135d54] cursor-pointer"
                    />
                    <label
                      htmlFor="kategori-motor"
                      className="text-sm font-medium text-stone-800 cursor-pointer flex-1 py-1"
                    >
                      Motor
                    </label>
                  </div>
                </div>
              </fieldset>

              {/* Transmisi Fieldset */}
              <fieldset className="border border-stone-300 rounded-xl p-4">
                <legend className="px-1.5 text-sm font-semibold text-stone-800">
                  Jenis Transmisi <span aria-hidden="true" className="text-red-600">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2.5 min-h-12 px-3 py-2 rounded-lg border border-stone-300 bg-stone-50/60 has-[:checked]:border-[#135d54] has-[:checked]:bg-[#e6f0ee]/60">
                    <input
                      id="transmisi-automatic"
                      name="transmisi"
                      type="radio"
                      value="AUTOMATIC"
                      checked={transmisi === "AUTOMATIC"}
                      onChange={() => setTransmisi("AUTOMATIC")}
                      className="h-4 w-4 accent-[#135d54] cursor-pointer"
                    />
                    <label
                      htmlFor="transmisi-automatic"
                      className="text-sm font-medium text-stone-800 cursor-pointer flex-1 py-1"
                    >
                      Automatic (Matic)
                    </label>
                  </div>

                  <div className="flex items-center gap-2.5 min-h-12 px-3 py-2 rounded-lg border border-stone-300 bg-stone-50/60 has-[:checked]:border-[#135d54] has-[:checked]:bg-[#e6f0ee]/60">
                    <input
                      id="transmisi-manual"
                      name="transmisi"
                      type="radio"
                      value="MANUAL"
                      checked={transmisi === "MANUAL"}
                      onChange={() => setTransmisi("MANUAL")}
                      className="h-4 w-4 accent-[#135d54] cursor-pointer"
                    />
                    <label
                      htmlFor="transmisi-manual"
                      className="text-sm font-medium text-stone-800 cursor-pointer flex-1 py-1"
                    >
                      Manual
                    </label>
                  </div>
                </div>
              </fieldset>
            </div>

            {/* 3. Harga Sewa per Hari & Kapasitas Penumpang */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="harga_per_hari"
                  className="block text-sm font-semibold text-stone-800 mb-1"
                >
                  Harga Sewa per Hari (IDR) <span aria-hidden="true" className="text-red-600">*</span>
                </label>
                <span
                  id="harga_per_hari-hint"
                  className="block text-xs text-stone-500 mb-1.5"
                >
                  Masukkan angka nominal Rupiah tanpa titik/koma (contoh: 350000).
                </span>
                <input
                  id="harga_per_hari"
                  name="harga_per_hari"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  required
                  enterKeyHint="next"
                  value={hargaPerHari}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/[^\d]/g, "");
                    setHargaPerHari(digitsOnly);
                    handleFieldInput("harga_per_hari", digitsOnly);
                  }}
                  onBlur={() => handleFieldBlur("harga_per_hari")}
                  placeholder="350000"
                  aria-invalid={
                    fieldErrors.harga_per_hari?.length ? "true" : "false"
                  }
                  aria-describedby={buildDescribedBy(
                    "harga_per_hari-hint",
                    "harga_per_hari-error",
                    Boolean(fieldErrors.harga_per_hari?.length)
                  )}
                  className={`${baseInputClass} ${
                    fieldErrors.harga_per_hari?.length
                      ? "border-red-600 bg-red-50/30"
                      : ""
                  }`}
                />
                {formattedPrice && !fieldErrors.harga_per_hari?.length && (
                  <p className="mt-1 text-xs font-medium text-[#135d54]">
                    Tarif tampil: {formattedPrice}
                  </p>
                )}
                {fieldErrors.harga_per_hari?.[0] && (
                  <p
                    id="harga_per_hari-error"
                    className="mt-1.5 text-xs sm:text-sm text-red-700 font-medium"
                  >
                    <span role="img" aria-label="Error">
                      ❌
                    </span>{" "}
                    {fieldErrors.harga_per_hari[0]}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="kapasitas"
                  className="block text-sm font-semibold text-stone-800 mb-1"
                >
                  Kapasitas Penumpang (Kursi) <span aria-hidden="true" className="text-red-600">*</span>
                </label>
                <span
                  id="kapasitas-hint"
                  className="block text-xs text-stone-500 mb-1.5"
                >
                  Jumlah maksimal penumpang (contoh: 2 untuk motor, 5–7 untuk mobil).
                </span>
                <input
                  id="kapasitas"
                  name="kapasitas"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  required
                  enterKeyHint="next"
                  value={kapasitas}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/[^\d]/g, "");
                    setKapasitas(digitsOnly);
                    handleFieldInput("kapasitas", digitsOnly);
                  }}
                  onBlur={() => handleFieldBlur("kapasitas")}
                  placeholder="5"
                  aria-invalid={
                    fieldErrors.kapasitas?.length ? "true" : "false"
                  }
                  aria-describedby={buildDescribedBy(
                    "kapasitas-hint",
                    "kapasitas-error",
                    Boolean(fieldErrors.kapasitas?.length)
                  )}
                  className={`${baseInputClass} ${
                    fieldErrors.kapasitas?.length
                      ? "border-red-600 bg-red-50/30"
                      : ""
                  }`}
                />
                {fieldErrors.kapasitas?.[0] && (
                  <p
                    id="kapasitas-error"
                    className="mt-1.5 text-xs sm:text-sm text-red-700 font-medium"
                  >
                    <span role="img" aria-label="Error">
                      ❌
                    </span>{" "}
                    {fieldErrors.kapasitas[0]}
                  </p>
                )}
              </div>
            </div>

            {/* 4. Lokasi / Kota Operasional */}
            <div>
              <label
                htmlFor="lokasi"
                className="block text-sm font-semibold text-stone-800 mb-1"
              >
                Lokasi / Kota Operasional <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <span
                id="lokasi-hint"
                className="block text-xs text-stone-500 mb-1.5"
              >
                Kota tempat kendaraan tersedia untuk diserahterimakan kepada penyewa.
              </span>
              <input
                id="lokasi"
                name="lokasi"
                type="text"
                list="lokasi-suggestions"
                required
                minLength={2}
                maxLength={100}
                enterKeyHint="next"
                value={lokasi}
                onChange={(e) => {
                  setLokasi(e.target.value);
                  handleFieldInput("lokasi", e.target.value);
                }}
                onBlur={() => handleFieldBlur("lokasi")}
                placeholder="Contoh: Yogyakarta, Sleman, Bantul"
                aria-invalid={fieldErrors.lokasi?.length ? "true" : "false"}
                aria-describedby={buildDescribedBy(
                  "lokasi-hint",
                  "lokasi-error",
                  Boolean(fieldErrors.lokasi?.length)
                )}
                className={`${baseInputClass} ${
                  fieldErrors.lokasi?.length
                    ? "border-red-600 bg-red-50/30"
                    : ""
                }`}
              />
              <datalist id="lokasi-suggestions">
                {CITY_SUGGESTIONS.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
              {fieldErrors.lokasi?.[0] && (
                <p
                  id="lokasi-error"
                  className="mt-1.5 text-xs sm:text-sm text-red-700 font-medium"
                >
                  <span role="img" aria-label="Error">
                    ❌
                  </span>{" "}
                  {fieldErrors.lokasi[0]}
                </p>
              )}
            </div>

            {/* 5. Foto Kendaraan (Direct URL / Public Asset Path) */}
            <div>
              <label
                htmlFor="foto_url"
                className="block text-sm font-semibold text-stone-800 mb-1"
              >
                URL atau Path Foto Kendaraan <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <span
                id="foto_url-hint"
                className="block text-xs text-stone-500 mb-1.5"
              >
                Masukkan URL gambar (https://...) atau pilih contoh aset lokal publik di bawah.
              </span>
              <input
                id="foto_url"
                name="foto_url"
                type="text"
                required
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                value={fotoUrl}
                onChange={(e) => {
                  setFotoUrl(e.target.value);
                  handleFieldInput("foto_url", e.target.value);
                }}
                onBlur={() => handleFieldBlur("foto_url")}
                placeholder="/hrv.webp atau https://..."
                aria-invalid={fieldErrors.foto_url?.length ? "true" : "false"}
                aria-describedby={buildDescribedBy(
                  "foto_url-hint",
                  "foto_url-error",
                  Boolean(fieldErrors.foto_url?.length)
                )}
                className={`${baseInputClass} ${
                  fieldErrors.foto_url?.length
                    ? "border-red-600 bg-red-50/30"
                    : ""
                }`}
              />

              {/* Quick Preset Buttons */}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-stone-500">Pilihan cepat:</span>
                <button
                  type="button"
                  onClick={() => {
                    setFotoUrl("/hrv.webp");
                    handleFieldInput("foto_url", "/hrv.webp");
                  }}
                  className="min-h-9 px-3 py-1 rounded-md border border-stone-300 bg-stone-50 hover:bg-[#e6f0ee] hover:border-[#135d54] text-xs font-medium text-stone-700 cursor-pointer transition-colors"
                >
                  Gunakan /hrv.webp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFotoUrl("/yaris.webp");
                    handleFieldInput("foto_url", "/yaris.webp");
                  }}
                  className="min-h-9 px-3 py-1 rounded-md border border-stone-300 bg-stone-50 hover:bg-[#e6f0ee] hover:border-[#135d54] text-xs font-medium text-stone-700 cursor-pointer transition-colors"
                >
                  Gunakan /yaris.webp
                </button>
              </div>

              {fieldErrors.foto_url?.[0] && (
                <p
                  id="foto_url-error"
                  className="mt-1.5 text-xs sm:text-sm text-red-700 font-medium"
                >
                  <span role="img" aria-label="Error">
                    ❌
                  </span>{" "}
                  {fieldErrors.foto_url[0]}
                </p>
              )}

              {/* Live Preview */}
              {fotoUrl.trim() && !fieldErrors.foto_url?.length && (
                <div className="mt-3 p-3 rounded-xl border border-stone-200 bg-stone-50 flex items-center gap-4">
                  <div className="w-28 h-20 rounded-lg overflow-hidden bg-stone-200 flex-shrink-0 border border-stone-300">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={fotoUrl.trim()}
                      alt="Pratinjau foto kendaraan"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="text-xs text-stone-600">
                    <p className="font-semibold text-stone-800">
                      Pratinjau Foto Unit
                    </p>
                    <p className="mt-0.5 break-all text-stone-500">
                      {fotoUrl.trim()}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* 6. Deskripsi Kendaraan */}
            <div>
              <label
                htmlFor="deskripsi"
                className="block text-sm font-semibold text-stone-800 mb-1"
              >
                Deskripsi &amp; Ketentuan Sewa
              </label>
              <span
                id="deskripsi-hint"
                className="block text-xs text-stone-500 mb-1.5"
              >
                Jelaskan kondisi fisik, fasilitas, syarat lepas kunci, dan aturan penggunaan (maks. 2000 karakter).
              </span>
              <textarea
                id="deskripsi"
                name="deskripsi"
                rows={4}
                maxLength={2000}
                value={deskripsi}
                onChange={(e) => {
                  setDeskripsi(e.target.value);
                  handleFieldInput("deskripsi", e.target.value);
                }}
                onBlur={() => handleFieldBlur("deskripsi")}
                placeholder="Contoh: Unit tahun 2023 kondisi prima, pajak hidup, AC dingin, syarat sewa KTP & SIM A aktif."
                aria-invalid={fieldErrors.deskripsi?.length ? "true" : "false"}
                aria-describedby={buildDescribedBy(
                  "deskripsi-hint",
                  "deskripsi-error",
                  Boolean(fieldErrors.deskripsi?.length)
                )}
                className="w-full px-3.5 py-3 bg-white border border-stone-400 rounded-lg text-base text-stone-900 placeholder:text-stone-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#135d54] focus:border-[#135d54] transition-colors"
              />
              {fieldErrors.deskripsi?.[0] && (
                <p
                  id="deskripsi-error"
                  className="mt-1.5 text-xs sm:text-sm text-red-700 font-medium"
                >
                  <span role="img" aria-label="Error">
                    ❌
                  </span>{" "}
                  {fieldErrors.deskripsi[0]}
                </p>
              )}
            </div>

            {/* Submit & Action Row */}
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
              <Link
                href="/host/vehicles"
                className="inline-flex items-center justify-center min-h-12 px-5 py-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-sm font-semibold text-stone-700 transition-colors"
              >
                Batal
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center min-h-12 px-6 py-3 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm sm:text-base font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting
                  ? "Menyimpan Kendaraan..."
                  : "Unggah Kendaraan ke Katalog"}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
