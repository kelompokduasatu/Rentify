import HostBookings from "@/components/HostBookings";
import { hostStatusFilter } from "@/lib/host-bookings";

export const metadata = { title: "Dashboard Host | Rentify" };

export default async function HostDashboardPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  return <HostBookings key={String(status)} filter={hostStatusFilter(status)} />;
}
