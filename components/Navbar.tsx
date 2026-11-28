"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { canManageFleet, readSession, signOut, type SessionUser } from "@/lib/session";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<SessionUser | null>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    function refreshSession() {
      readSession(controller.signal)
        .then((user) => { if (!controller.signal.aborted) setSession(user); })
        .catch(() => { if (!controller.signal.aborted) setSession(null); });
    }
    refreshSession();
    window.addEventListener("focus", refreshSession);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refreshSession);
    };
  }, [pathname]);

  async function handleLogout() {
    setSigningOut(true);
    setError("");
    try {
      await signOut();
      setSession(null);
      setMenuOpen(false);
      router.replace("/");
      router.refresh();
    } catch {
      setError("Gagal keluar. Silakan coba lagi.");
    } finally {
      setSigningOut(false);
    }
  }

  const links = [
    { label: "Katalog", href: "/vehicles" },
    { label: "Tentang", href: "/about" },
    ...(canManageFleet(session ?? null) ? [{ label: "Dashboard Host", href: "/host/dashboard" }] : []),
    ...(session ? [{ label: "Pesanan", href: "/bookings" }, { label: "Profil", href: "/profile" }] : []),
  ];
  const navLink = "inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF] focus-visible:outline-2 focus-visible:outline-offset-2";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#EBEEEA] bg-white text-[#172525]">
      <div className="mx-auto flex min-h-[72px] max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 sm:px-6">
        <Link href="/" aria-label="Rentify" className="text-2xl font-bold tracking-tight text-[#0F5B5B]">
          rentify<span aria-hidden="true" className="text-[#D99A3D]">.</span>
        </Link>
        <button type="button" aria-expanded={menuOpen} aria-controls="rentify-navigation"
          onClick={() => setMenuOpen(!menuOpen)} className={`${navLink} md:hidden`}>
          {menuOpen ? "Tutup menu" : "Menu"}
        </button>
        <nav id="rentify-navigation" aria-label="Navigasi utama"
          className={`${menuOpen ? "flex" : "hidden"} w-full flex-col items-stretch gap-1 pb-3 md:flex md:w-auto md:flex-row md:items-center md:pb-0`}>
          {links.map(({ href, label }) => (
            <Link key={href} href={href} onClick={() => setMenuOpen(false)}
              aria-current={pathname === href ? "page" : undefined}
              className={`${navLink} ${pathname === href ? "bg-[#E8F2EF]" : ""}`}>
              {label}
            </Link>
          ))}
          {session ? (
            <button type="button" className={navLink} onClick={handleLogout} disabled={signingOut}>
              {signingOut ? "Keluar…" : "Keluar"}
            </button>
          ) : session === null ? (
            <>
              <Link href="/" onClick={() => setMenuOpen(false)} className={navLink}>Masuk</Link>
              <Link href="/register" onClick={() => setMenuOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#0F5B5B] px-4 text-sm font-semibold text-white hover:bg-[#094444] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5B5B]">
                Daftar
              </Link>
            </>
          ) : null}
        </nav>
        {error && <p role="alert" className="w-full pb-3 text-sm text-[#A33D36]">{error}</p>}
      </div>
    </header>
  );
}
