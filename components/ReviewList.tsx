import Link from "next/link";
import UserAvatar from "./UserAvatar";
import { rentalDate } from "@/lib/format";
import type { UserReviewItem } from "@/lib/users";

interface ReviewListProps {
  reviews: UserReviewItem[];
  emptyMessage: string;
  mode?: "received" | "given";
}

export default function ReviewList({
  reviews,
  emptyMessage,
  mode = "received",
}: ReviewListProps) {
  if (reviews.length === 0) {
    return <p className="text-sm text-[#465454]">{emptyMessage}</p>;
  }

  return (
    <ul className="divide-y divide-[#EBEEEA]">
      {reviews.map((review) => {
        const directionLabel =
          review.direction === "GUEST_TO_HOST"
            ? "Penilaian untuk Pemilik"
            : "Penilaian untuk Penyewa";

        return (
          <li key={review.id} className="py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={review.reviewer.image}
                  name={review.reviewer.name}
                  sizeClass="size-10 text-sm"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {mode === "received" ? (
                      <Link
                        href={`/users/${review.reviewer.id}`}
                        className="text-sm font-semibold text-[#172525] hover:text-[#0F5B5B] hover:underline"
                      >
                        {review.reviewer.name || "Pengguna Rentify"}
                      </Link>
                    ) : (
                      <Link
                        href={`/users/${review.targetUserId}`}
                        className="text-sm font-semibold text-[#172525] hover:text-[#0F5B5B] hover:underline"
                      >
                        Lihat profil penerima
                      </Link>
                    )}
                    <span className="rounded-md bg-[#F7F6F2] px-2 py-0.5 text-xs font-medium text-[#465454]">
                      {directionLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#465454]">
                    {rentalDate.format(new Date(review.createdAt))} ·{" "}
                    <Link
                      href={`/vehicles/${review.vehicle.id}`}
                      className="font-medium text-[#0F5B5B] hover:underline"
                    >
                      {review.vehicle.merk_model}
                    </Link>
                  </p>
                </div>
              </div>
              <p
                className="text-sm font-semibold text-[#80521B]"
                aria-label={`Rating ${review.rating} dari 5`}
              >
                ★ {review.rating}/5
              </p>
            </div>
            <p className="mt-2.5 whitespace-pre-line break-words text-sm leading-relaxed text-[#465454]">
              {review.testimoni}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
