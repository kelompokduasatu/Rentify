import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import BookingCheckout from "@/components/BookingCheckout";

export const metadata = { title: "Detail pemesanan | Rentify" };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) notFound();

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <Link href="/bookings" className="mb-3 inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline">← Pesanan saya</Link>
        <BookingCheckout id={Number(id)} />
      </main>
    </div>
  );
}
