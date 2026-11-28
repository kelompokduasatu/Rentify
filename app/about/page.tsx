import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Tentang Rentify",
  description: "Kenali Rentify, platform sewa kendaraan antar pengguna.",
};

export default function AboutPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-stone-50 text-stone-900">
        <div className="mx-auto max-w-5xl px-6 py-16 sm:py-24">
          <h1 className="text-4xl font-bold tracking-tight text-teal-950 sm:text-5xl">
            Tentang Rentify
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-stone-700">
            Rentify mempertemukan pemilik kendaraan dengan orang yang membutuhkan
            kendaraan sewaan. Pemilik bisa menawarkan kendaraan yang sedang
            tidak digunakan, sementara penyewa bisa mencari kendaraan sesuai
            kebutuhan perjalanan.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="text-xl font-semibold text-teal-950">Untuk penyewa</h2>
              <p className="mt-2 text-stone-700">
                Temukan kendaraan untuk perjalanan harian atau liburan.
              </p>
            </section>
            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="text-xl font-semibold text-teal-950">Untuk pemilik</h2>
              <p className="mt-2 text-stone-700">
                Daftarkan kendaraan dan tentukan tarif sewanya.
              </p>
            </section>
          </div>
          <Link
            href="/vehicles"
            className="mr-3 mt-8 inline-block rounded-lg bg-[#0F5B5B] px-5 py-3 font-semibold text-white hover:bg-[#094444]"
          >
            Jelajahi kendaraan
          </Link>
          <Link
            href="/register"
            className="mt-3 inline-block rounded-lg border border-[#0F5B5B] px-5 py-3 font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF]"
          >
            Daftar di Rentify
          </Link>
        </div>
      </main>
    </>
  );
}
