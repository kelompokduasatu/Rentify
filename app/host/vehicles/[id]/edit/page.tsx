import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import VehicleEditForm from "@/components/VehicleEditForm";

export const metadata = { title: "Edit kendaraan | Rentify" };

export default async function EditVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) notFound();

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#172525]">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <VehicleEditForm key={id} id={Number(id)} />
      </main>
    </div>
  );
}
