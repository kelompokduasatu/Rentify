"use client";

import Image from "next/image";
import { useState } from "react";
import { vehiclePhotoUrl } from "@/lib/vehicle-photo-url";

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  sizeClass?: string;
}

export default function UserAvatar({
  src,
  name,
  sizeClass = "size-14 text-lg",
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState("");
  const resolved = src ? vehiclePhotoUrl(src) : "";
  const initial = name?.trim() ? name.trim().charAt(0).toUpperCase() : "R";

  return (
    <div
      className={`relative flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#EBEEEA] bg-[#E8F2EF] font-bold text-[#0F5B5B] ${sizeClass}`}
    >
      {resolved && failedUrl !== resolved ? (
        <Image
          src={resolved}
          alt={name ? `Foto profil ${name}` : "Foto profil"}
          fill
          unoptimized
          onError={() => setFailedUrl(resolved)}
          className="object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </div>
  );
}
