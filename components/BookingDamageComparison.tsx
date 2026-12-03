import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { bookingErrorMessage, compareConditionPhotos, type ConditionAngle, type ConditionComparison } from "@/lib/bookings";

const statusLabels = {
  POSSIBLE_NEW_DAMAGE: "Indikasi kerusakan baru",
  NO_VISIBLE_CHANGE: "Tidak terlihat perubahan",
  INSUFFICIENT_EVIDENCE: "Bukti belum cukup",
};

const reasonLabels = {
  POOR_IMAGE_QUALITY: "Kualitas foto kurang jelas.",
  VIEW_MISMATCH: "Kendaraan atau sudut foto berbeda.",
  INSUFFICIENT_OVERLAP: "Area yang sama kurang terlihat pada kedua foto.",
  AMBIGUOUS_CHANGE: "Perubahan fisik belum bisa dibedakan dari pantulan atau pencahayaan.",
};

const findingLabels = {
  SCRATCH: "Goresan", DENT: "Penyok", CRACK: "Retak", BROKEN_PART: "Bagian rusak", OTHER: "Lainnya",
};

export default function BookingDamageComparison({ bookingId, angle, angleLabel }: {
  bookingId: number;
  angle: ConditionAngle;
  angleLabel: string;
}) {
  const active = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ConditionComparison>();

  useEffect(() => () => active.current?.abort(), []);

  async function compare() {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setPending(true);
    setError("");
    try {
      const comparison = await compareConditionPhotos(bookingId, angle, request.signal);
      if (!request.signal.aborted) setResult(comparison);
    } catch (error) {
      if (!request.signal.aborted) setError(bookingErrorMessage(error, "Foto belum bisa dibandingkan. Coba lagi."));
    } finally {
      active.current = null;
      if (!request.signal.aborted) setPending(false);
    }
  }

  return (
    <div className="mt-3">
      {!result && <Button type="button" size="small" variant="secondary" isLoading={pending} onClick={() => void compare()}>
        {error ? "Coba bandingkan lagi" : "Analisis foto"}<span className="sr-only"> {angleLabel}</span>
      </Button>}
      {pending && <p role="status" className="mt-2 text-sm text-[#465454]">Menganalisis foto {angleLabel.toLowerCase()}…</p>}
      {error && <p role="alert" className="mt-2 text-sm text-[#A33D36]">{error}</p>}
      {result && (
        <div aria-live="polite" className="space-y-2 rounded-xl border border-[#EBEEEA] bg-[#F7F6F2] p-4 text-sm">
          <h4 className="font-semibold text-[#0F5B5B]">{statusLabels[result.status]}</h4>
          <p className="text-[#465454]">{result.summary}</p>
          {result.status === "INSUFFICIENT_EVIDENCE" && <p className="font-medium text-[#465454]">{reasonLabels[result.reason]}</p>}
          {result.status === "POSSIBLE_NEW_DAMAGE" && (
            <ul className="list-disc space-y-1 pl-5 text-[#465454]">
              {result.findings.map((finding, index) => (
                <li key={`${finding.area}-${index}`}><strong>{findingLabels[finding.type]} · {finding.area}</strong>. {finding.evidence}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
