import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid flex-1 place-items-center bg-stone-50 px-6 py-16 text-center text-stone-900">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-teal-950 sm:text-4xl">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-3 text-stone-700">
          Periksa alamat halaman atau kembali ke halaman utama Rentify.
        </p>
        <Link
          href="/"
          className="mt-7 inline-block rounded-lg bg-teal-800 px-5 py-3 font-semibold text-white hover:bg-teal-900"
        >
          Kembali ke halaman utama
        </Link>
      </div>
    </main>
  );
}
