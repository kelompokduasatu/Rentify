"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function CatalogRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
      className="mt-4 min-h-11 rounded-lg bg-[#0F5B5B] px-5 font-semibold text-white hover:bg-[#094444] disabled:opacity-60">
      {pending ? "Memuat ulang…" : "Coba lagi"}
    </button>
  );
}
