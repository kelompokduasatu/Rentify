"use client";

import Image from "next/image";
import { useState } from "react";

export default function VehiclePhoto({ src, name, eager = false }: {
  src: string;
  name: string;
  eager?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState("");
  return (
    <div className="relative flex aspect-video items-center justify-center overflow-hidden bg-[#E8F2EF] text-sm text-[#465454]">
      {src && failedUrl !== src ? (
        <Image src={src} alt={name} fill unoptimized loading={eager ? "eager" : "lazy"}
          onError={() => setFailedUrl(src)} className="object-cover" />
      ) : (
        <span>Foto belum tersedia</span>
      )}
    </div>
  );
}
