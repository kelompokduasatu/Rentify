"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import FleetAccessMessage from "@/components/FleetAccessMessage";
import Navbar from "@/components/Navbar";
import { BACKEND_URL, canManageFleet, readSession, type SessionUser } from "@/lib/session";
import { vehiclePhotoUrl } from "@/lib/vehicle-photo-url";

type VehicleCategory = "MOBIL" | "MOTOR";
type TransmissionType = "AUTOMATIC" | "MANUAL";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

async function uploadVehiclePhoto(file: File): Promise<string> {
  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("File foto tidak bisa dibaca. Pilih ulang foto Anda."));
    reader.readAsDataURL(file);
  });
  const response = await fetch(`${BACKEND_URL}/api/vehicles/upload-photo`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64 }),
  });
  const result: { success?: boolean; foto_url?: string; message?: string } =
    await response.json();
  if (!response.ok || !result.success || !result.foto_url) {
    throw new Error(result.message ?? "Foto tidak berhasil diunggah. Silakan coba lagi.");
  }
  return result.foto_url;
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

  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [sessionError, setSessionError] = useState(false);

  const [merkModel, setMerkModel] = useState("");
  const [kategori, setKategori] = useState<VehicleCategory>("MOBIL");
  const [transmisi, setTransmisi] = useState<TransmissionType>("AUTOMATIC");
  const [hargaPerHari, setHargaPerHari] = useState("");
  const [kapasitas, setKapasitas] = useState("5");
  const [lokasi, setLokasi] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState<{ file: File; previewUrl: string } | null>(null);
  const [deskripsi, setDeskripsi] = useState("");

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<VehicleFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const formRef = useRef<HTMLFormElement>(null);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploadedPhotoRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedPhoto) return;
    return () => URL.revokeObjectURL(selectedPhoto.previewUrl);
  }, [selectedPhoto]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchSession() {
      try {
        const user = await readSession(signal);
        if (!signal.aborted) setCurrentUser(user);
      } catch {
        if (!signal.aborted) setSessionError(true);
      } finally {
        if (!signal.aborted) {
          setAuthChecking(false);
        }
      }
    }

    fetchSession();
    return () => {
      controller.abort();
      if (announceTimerRef.current) {
        clearTimeout(announceTimerRef.current);
      }
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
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

  const handlePhotoSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const error = !PHOTO_TYPES.includes(file.type)
      ? "Pilih foto berformat JPG, PNG, atau WebP."
      : file.size === 0 || file.size > PHOTO_MAX_BYTES
        ? "Pilih file foto yang berisi gambar dan berukuran maksimal 5 MB."
        : undefined;
    if (error) {
      setFieldErrors((previous) => ({ ...previous, foto_url: [error] }));
      announcePolite(error);
      return;
    }
    uploadedPhotoRef.current = null;
    setSelectedPhoto({ file, previewUrl: URL.createObjectURL(file) });
    setFieldErrors((previous) => ({ ...previous, foto_url: undefined }));
    setErrorMessage(null);
  };

  const removePhoto = () => {
    uploadedPhotoRef.current = null;
    setSelectedPhoto(null);
    setFieldErrors((previous) => ({ ...previous, foto_url: undefined }));
    setErrorMessage(null);
    formRef.current?.querySelector<HTMLElement>("#foto_file")?.focus();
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
        if (selectedPhoto) return undefined;
        const val = (overrideValue ?? fotoUrl).trim();
        if (!val) {
          return ["Pilih file foto atau masukkan tautan foto kendaraan."];
        }
        if (!vehiclePhotoUrl(val)) {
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
    if (!canManageFleet(currentUser) || submitting || successMessage) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!validateAllAndFocusFirst()) {
      return;
    }

    setSubmitting(true);

    try {
      const photoPath = selectedPhoto
        ? (uploadedPhotoRef.current ??= await uploadVehiclePhoto(selectedPhoto.file))
        : fotoUrl.trim();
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
          foto_url: photoPath,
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

      redirectTimerRef.current = setTimeout(() => {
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

  const isAuthorizedHost = canManageFleet(currentUser);
  const photoPreviewUrl = selectedPhoto?.previewUrl ?? vehiclePhotoUrl(fotoUrl);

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

          {!authChecking && isAuthorizedHost && (
            <Link
              href="/host/vehicles"
              className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-sm font-medium text-stone-700 transition-colors self-start"
            >
              &larr; Lihat Armada Saya
            </Link>
          )}
        </div>

        {authChecking && (
          <div role="status" className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            Memeriksa akses pengelolaan armada…
          </div>
        )}
        {!authChecking && sessionError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            Sesi akun belum bisa diperiksa. Muat ulang halaman untuk mencoba lagi.
          </div>
        )}
        {!authChecking && !sessionError && !isAuthorizedHost && (
          <FleetAccessMessage user={currentUser} />
        )}
        {!authChecking && isAuthorizedHost && <section className="bg-white rounded-2xl p-6 sm:p-10 shadow-sm border border-stone-200/90">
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

            {/* 5. Foto Kendaraan */}
            <div>
              <p className="mb-1 text-sm font-semibold text-stone-800">Foto kendaraan</p>
              <p id="foto_file_hint" className="mb-2 text-xs text-stone-600">
                Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 5 MB.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  id="foto_file"
                  type="file"
                  accept={PHOTO_TYPES.join(",")}
                  disabled={submitting || Boolean(successMessage)}
                  aria-describedby={buildDescribedBy("foto_file_hint", "foto_url-error", Boolean(fieldErrors.foto_url?.length))}
                  onChange={handlePhotoSelection}
                  className="peer sr-only"
                />
                <label
                  htmlFor="foto_file"
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[#135d54] px-4 text-sm font-semibold text-[#135d54] hover:bg-[#e6f0ee] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                >
                  {selectedPhoto ? "Ganti foto" : "Pilih foto"}
                </label>
                {selectedPhoto && (
                  <button
                    type="button"
                    onClick={removePhoto}
                    disabled={submitting || Boolean(successMessage)}
                    className="min-h-11 rounded-lg px-3 text-sm font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                  >
                    Hapus pilihan
                  </button>
                )}
              </div>
              {!selectedPhoto && (
                <div className="mt-4">
                  <label
                    htmlFor="foto_url"
                    className="block text-sm font-semibold text-stone-800 mb-1"
                  >
                    Atau gunakan tautan foto
                  </label>
                  <span
                    id="foto_url-hint"
                    className="block text-xs text-stone-500 mb-1.5"
                  >
                    Tempel tautan gambar yang bisa dibuka publik.
                  </span>
                  <input
                    id="foto_url"
                    name="foto_url"
                    type="text"
                    disabled={submitting || Boolean(successMessage)}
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
                    placeholder="https://..."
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
                </div>
              )}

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
              {photoPreviewUrl && (selectedPhoto || !fieldErrors.foto_url?.length) && (
                <div className="mt-3 p-3 rounded-xl border border-stone-200 bg-stone-50 flex items-center gap-4">
                  <div className="w-28 h-20 rounded-lg overflow-hidden bg-stone-200 flex-shrink-0 border border-stone-300">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreviewUrl}
                      alt="Pratinjau foto kendaraan"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="text-xs text-stone-600">
                    <p className="font-semibold text-stone-800">
                      Pratinjau foto
                    </p>
                    <p className="mt-0.5 break-all text-stone-500">
                      {selectedPhoto?.file.name ?? fotoUrl.trim()}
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
                disabled={submitting || Boolean(successMessage)}
                className="inline-flex items-center justify-center min-h-12 px-6 py-3 rounded-lg bg-[#135d54] hover:bg-[#0f4a43] text-white text-sm sm:text-base font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting
                  ? "Menyimpan Kendaraan..."
                  : "Unggah Kendaraan ke Katalog"}
              </button>
            </div>
          </form>
        </section>}
      </main>
    </div>
  );
}
