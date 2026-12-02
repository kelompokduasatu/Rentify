import Link from "next/link";
import Navbar from "@/components/Navbar";

export default function UserNotFound() {
  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Pengguna tidak ditemukan</h1>
        <p className="mt-3 text-[#465454]">
          Periksa kembali tautan profil atau kembali jelajahi katalog kendaraan.
        </p>
        <Link
          href="/vehicles"
          className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-5 font-semibold text-white hover:bg-[#094444]"
        >
          Kembali ke katalog
        </Link>
      </main>
    </div>
  );
}
