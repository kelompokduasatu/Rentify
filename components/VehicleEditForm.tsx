"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { loginHref } from "@/lib/bookings";
import { availabilityLabels, FleetError, isAvailability, readFleetVehicle, updateFleetVehicle, type FleetVehicle, type VehicleUpdate } from "@/lib/fleet-vehicles";
import { rupiah } from "@/lib/format";
import { canManageFleet, readSession } from "@/lib/session";

const panel = "rounded-2xl border border-[#EBEEEA] bg-white p-5 shadow-sm sm:p-6";
const textLink = "inline-flex min-h-11 items-center font-semibold text-[#0F5B5B] hover:underline";
const primaryLink = "inline-flex min-h-11 items-center rounded-lg bg-[#0F5B5B] px-4 font-semibold text-white hover:bg-[#094444]";
const priceErrorMessage = "Masukkan tarif dalam rupiah utuh antara Rp 1 dan Rp 100.000.000.";

type AccessIssue = "login" | "forbidden" | "missing";
type LoadState = { kind: "loading" } | { kind: AccessIssue } |
  { kind: "error"; message: string } | { kind: "ready"; vehicle: FleetVehicle; ownerId: string };

function accessIssue(error: unknown): AccessIssue | undefined {
  if (!(error instanceof FleetError)) return;
  if (error.status === 401) return "login";
  if (error.status === 403) return "forbidden";
  if (error.status === 404) return "missing";
}

function matchesUpdate(vehicle: FleetVehicle, changes: VehicleUpdate) {
  return (changes.harga_per_hari === undefined || changes.harga_per_hari === vehicle.harga_per_hari) &&
    (changes.status_ketersediaan === undefined || changes.status_ketersediaan === vehicle.status_ketersediaan);
}

function VehicleEditor({ initial, ownerId, onAccessIssue }: {
  initial: FleetVehicle;
  ownerId: string;
  onAccessIssue: (issue: AccessIssue) => void;
}) {
  const [vehicle, setVehicle] = useState(initial);
  const [price, setPrice] = useState(String(initial.harga_per_hari));
  const [availability, setAvailability] = useState(initial.status_ketersediaan);
  const [priceError, setPriceError] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<VehicleUpdate>();
  const active = useRef(false);
  const priceInput = useRef<HTMLInputElement>(null);

  const numberPrice = Number(price);
  const priceValid = /^\d+$/.test(price) && Number.isSafeInteger(numberPrice) && numberPrice > 0 && numberPrice <= 100_000_000;
  const priceChanged = priceValid ? numberPrice !== vehicle.harga_per_hari : price !== String(vehicle.harga_per_hari);
  const availabilityChanged = availability !== vehicle.status_ketersediaan;

  async function readLatest() {
    const session = await readSession();
    if (!session) throw new FleetError(401, "Masuk kembali.");
    if (session.id !== ownerId || !canManageFleet(session)) throw new FleetError(403, "Akses ditolak.");
    const latest = await readFleetVehicle(vehicle.id);
    if (latest.host_id !== ownerId) throw new FleetError(403, "Akses ditolak.");
    return latest;
  }

  function applyLatest(latest: FleetVehicle, keepDraft: boolean) {
    setVehicle(latest);
    if (!keepDraft || !priceChanged) setPrice(String(latest.harga_per_hari));
    if (!keepDraft || !availabilityChanged) setAvailability(latest.status_ketersediaan);
  }

  function handleError(error: unknown, fallback: string) {
    const issue = accessIssue(error);
    if (issue) onAccessIssue(issue);
    else setError(error instanceof FleetError ? error.message : fallback);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || unconfirmed || (!priceChanged && !availabilityChanged)) return;
    setError("");
    setSaved(false);
    if (priceChanged && !priceValid) {
      setPriceError(priceErrorMessage);
      priceInput.current?.focus();
      return;
    }
    const fields: VehicleUpdate = {};
    if (priceChanged) fields.harga_per_hari = numberPrice;
    if (availabilityChanged && isAvailability(availability)) fields.status_ketersediaan = availability;
    if (Object.keys(fields).length === 0) return;

    active.current = true;
    setBusy(true);
    let patchStarted = false;
    try {
      const latest = await readLatest();
      if (matchesUpdate(latest, fields)) {
        applyLatest(latest, false);
        setSaved(true);
        return;
      }
      if ((priceChanged && latest.harga_per_hari !== vehicle.harga_per_hari) ||
          (availabilityChanged && latest.status_ketersediaan !== vehicle.status_ketersediaan)) {
        applyLatest(latest, true);
        setError("Tarif atau ketersediaan sudah berubah. Periksa nilai yang tersimpan sebelum menyimpan lagi.");
        return;
      }
      patchStarted = true;
      const updated = await updateFleetVehicle(vehicle.id, fields);
      applyLatest(updated, false);
      setSaved(true);
    } catch (error) {
      if (patchStarted && (!(error instanceof FleetError) || error.status >= 500)) {
        setUnconfirmed(fields);
        setError("Hasil penyimpanan belum diketahui. Periksa data terbaru sebelum mencoba lagi.");
      } else {
        handleError(error, "Perubahan belum dapat disimpan. Coba lagi.");
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  async function checkSaved() {
    if (active.current || !unconfirmed) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const latest = await readLatest();
      const applied = matchesUpdate(latest, unconfirmed);
      applyLatest(latest, !applied);
      setSaved(applied);
      if (!applied) setError("Perubahan belum tersimpan. Periksa nilai terbaru, lalu coba simpan lagi.");
      setUnconfirmed(undefined);
    } catch (error) {
      handleError(error, "Data terbaru belum dapat diperiksa. Coba lagi.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  function updateDraft() {
    setPriceError("");
    setError("");
    setSaved(false);
  }

  return (
    <div className={panel}>
      <h1 className="text-3xl font-bold tracking-tight">Edit kendaraan</h1>
      <p className="mt-2 text-lg font-semibold">{vehicle.merk_model}</p>
      <p className="mt-1 text-sm text-[#465454]">{vehicle.lokasi} · Unit #{vehicle.id}</p>
      <form onSubmit={save} noValidate className="mt-6 space-y-5" aria-busy={busy}>
        <fieldset disabled={busy || Boolean(unconfirmed)} className="space-y-4">
          <Input ref={priceInput} id="fleet-price" label="Tarif sewa per hari (Rp)"
            inputMode="numeric" value={price} required error={priceError || undefined}
            onChange={(event) => { setPrice(event.target.value); updateDraft(); }}
            helperText={`Tarif tersimpan: ${rupiah.format(vehicle.harga_per_hari)} per hari.`} />
          <div>
            <label htmlFor="fleet-availability" className="block text-sm font-medium">Ketersediaan</label>
            <select id="fleet-availability" className="mt-1.5 min-h-12 w-full rounded-lg border border-[#84928D] bg-white px-3 text-base focus-visible:outline-[#0F5B5B]"
              aria-describedby="fleet-availability-help" value={availability}
              onChange={(event) => { setAvailability(event.target.value); updateDraft(); }}>
              {!isAvailability(vehicle.status_ketersediaan) && <option value={vehicle.status_ketersediaan}>Status belum dikenal</option>}
              {Object.entries(availabilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p id="fleet-availability-help" className="mt-1.5 text-xs text-[#465454]">
              Status tersimpan: {isAvailability(vehicle.status_ketersediaan) ? availabilityLabels[vehicle.status_ketersediaan] : "Belum dikenal"}.
            </p>
            {availabilityChanged && availability !== "AVAILABLE" && (
              <p className="mt-3 rounded-lg bg-[#FCF2DF] p-3 text-sm text-[#80521B]">
                Pesanan baru dan pembayaran pesanan tertunda untuk kendaraan ini tidak bisa dilanjutkan selama kendaraan tidak tersedia.
              </p>
            )}
          </div>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-[#FBEDEA] p-3 text-sm text-[#A33D36]">{error}</p>}
        {saved && <p role="status" className="rounded-lg bg-[#EBF4EE] p-3 text-sm text-[#2D624C]">Perubahan kendaraan tersimpan.</p>}
        <div className="flex flex-wrap gap-3">
          {unconfirmed ? (
            <Button type="button" isLoading={busy} onClick={() => void checkSaved()}>Periksa data terbaru</Button>
          ) : (
            <Button type="submit" isLoading={busy} disabled={!priceChanged && !availabilityChanged}>Simpan perubahan</Button>
          )}
          {!busy && <Link href="/host/vehicles" className={textLink}>Kembali ke armada</Link>}
        </div>
      </form>
    </div>
  );
}

export default function VehicleEditForm({ id }: { id: number }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const session = await readSession(controller.signal);
        if (controller.signal.aborted) return;
        if (!session || !canManageFleet(session)) {
          setState({ kind: session ? "forbidden" : "login" });
          return;
        }
        const vehicle = await readFleetVehicle(id, controller.signal);
        if (!controller.signal.aborted) setState(vehicle.host_id === session.id
          ? { kind: "ready", vehicle, ownerId: session.id }
          : { kind: "forbidden" });
      } catch (error) {
        if (controller.signal.aborted) return;
        const issue = accessIssue(error);
        setState(issue ? { kind: issue } : { kind: "error", message: "Kendaraan belum bisa dimuat. Coba lagi." });
      }
    })();
    return () => controller.abort();
  }, [id, attempt]);

  if (state.kind === "ready") return <VehicleEditor initial={state.vehicle} ownerId={state.ownerId} onAccessIssue={(issue) => setState({ kind: issue })} />;
  if (state.kind === "loading") return <p role="status" className={panel}>Memuat kendaraan…</p>;

  return (
    <div className={panel}>
      <h1 className="text-2xl font-bold">
        {state.kind === "login" ? "Masuk untuk mengedit kendaraan"
          : state.kind === "forbidden" ? "Akses edit dibatasi"
          : state.kind === "missing" ? "Kendaraan tidak ditemukan"
          : "Kendaraan tidak dapat dimuat"}
      </h1>
      {state.kind === "login" && (
        <Link href={loginHref(`/host/vehicles/${id}/edit`)} className={`${primaryLink} mt-3`}>Masuk</Link>
      )}
      {state.kind === "forbidden" && (
        <p className="mt-2 text-sm text-[#465454]">Hanya akun terverifikasi yang memiliki kendaraan ini yang bisa mengeditnya.</p>
      )}
      {state.kind === "error" && (
        <>
          <p role="alert" className="mt-2 text-sm text-[#A33D36]">{state.message}</p>
          <Button type="button" size="small" className="mt-3" onClick={() => {
            setState({ kind: "loading" });
            setAttempt((value) => value + 1);
          }}>Coba lagi</Button>
        </>
      )}
      <Link href="/host/vehicles" className={`${textLink} ml-2 mt-3`}>Kembali ke armada</Link>
    </div>
  );
}
