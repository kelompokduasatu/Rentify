import Link from "next/link";
import type { SessionUser } from "@/lib/session";

export default function FleetAccessMessage({ user }: { user: SessionUser | null }) {
  const needsVerification = user?.role === "HOST" || user?.role === "ADMIN";

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-6 text-center sm:p-8">
      <h2 className="text-lg font-bold text-stone-900">
        {!user ? "Masuk untuk mengelola armada" : needsVerification ? "Verifikasi akun diperlukan" : "Armada hanya untuk Host"}
      </h2>
      <p className="mt-2 text-sm text-stone-600">
        {!user
          ? "Masuk dengan akun Host terverifikasi untuk melihat dan mengelola kendaraan Anda."
          : needsVerification
            ? "Cek status verifikasi akun Anda melalui halaman profil."
            : "Anda tetap bisa mencari dan menyewa kendaraan dari katalog Rentify."}
      </p>
      <Link
        href={!user ? "/" : needsVerification ? "/profile" : "/vehicles"}
        className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#135d54] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0f4a43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#135d54]"
      >
        {!user ? "Masuk" : needsVerification ? "Buka profil" : "Lihat katalog"}
      </Link>
    </div>
  );
}
