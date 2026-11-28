import { notFound } from "next/navigation";
import HostBookings from "@/components/HostBookings";
import { hostStatusFilter } from "@/lib/host-bookings";

export const metadata = { title: "Detail pesanan Host | Rentify" };

export default async function HostBookingPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const [{ id }, { status }] = await Promise.all([params, searchParams]);
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) notFound();
  return <HostBookings key={id} id={Number(id)} filter={hostStatusFilter(status)} />;
}
