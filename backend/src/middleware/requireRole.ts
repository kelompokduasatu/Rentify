import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@prisma/client";
import type { AuthSession } from "../types/auth";
import { getAuthSession } from "../lib/auth";
import { prisma } from "../lib/prisma";

// Sesi hasil verifikasi JWT disimpan di res.locals supaya handler di
// belakang middleware tidak perlu memanggil getSession() lagi.
async function ambilSesi(req: Request, res: Response): Promise<AuthSession | null> {
  if (res.locals.session) return res.locals.session as AuthSession;

  const session = await getAuthSession(req);
  res.locals.session = session;
  return session;
}

/** Hanya memastikan ada sesi valid, tanpa peduli peran. */
export function requireAuth() {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await ambilSesi(req, res);

      if (!session?.user) {
        res.status(401).json({ success: false, message: "Belum login." });
        return;
      }

      next();
    } catch (error) {
      console.error("[requireAuth]", error);
      res.status(500).json({
        success: false,
        message: "Terjadi kesalahan saat memeriksa sesi.",
      });
    }
  };
}

/** Memastikan ada sesi valid DAN perannya termasuk salah satu `roles`. */
export function requireRole(...roles: UserRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await ambilSesi(req, res);

      if (!session?.user) {
        res.status(401).json({ success: false, message: "Belum login." });
        return;
      }

      if (!session.user.role || !roles.includes(session.user.role)) {
        res.status(403).json({
          success: false,
          message: `Akses ditolak. Endpoint ini hanya untuk peran: ${roles.join(", ")}.`,
        });
        return;
      }

      next();
    } catch (error) {
      console.error("[requireRole]", error);
      res.status(500).json({
        success: false,
        message: "Terjadi kesalahan saat memeriksa sesi.",
      });
    }
  };
}

/**
 * Memastikan pengguna login dengan peran HOST (atau ADMIN) DAN berstatus VERIFIED.
 * Sesuai spesifikasi Fitur 2: hanya Host yang telah login dan terverifikasi
 * yang dapat mengunggah atau mengelola armada kendaraan.
 */
export function requireVerifiedHost() {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await ambilSesi(req, res);

      if (!session?.user) {
        res.status(401).json({ success: false, message: "Belum login." });
        return;
      }

      const allowedRoles: UserRole[] = ["HOST", "ADMIN"];
      if (!session.user.role || !allowedRoles.includes(session.user.role)) {
        res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Hanya pengguna dengan peran HOST yang dapat mengelola armada kendaraan.",
        });
        return;
      }

      let verificationStatus = session.user.verificationStatus;
      if (verificationStatus !== "VERIFIED") {
        // Fallback ke database jika status di token belum terbarui
        const dbUser = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { verificationStatus: true },
        });
        if (dbUser) {
          verificationStatus = dbUser.verificationStatus;
          session.user.verificationStatus = dbUser.verificationStatus;
        }
      }

      if (verificationStatus !== "VERIFIED") {
        res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Akun Host Anda harus berstatus VERIFIED untuk dapat mengunggah kendaraan.",
        });
        return;
      }

      next();
    } catch (error) {
      console.error("[requireVerifiedHost]", error);
      res.status(500).json({
        success: false,
        message: "Terjadi kesalahan saat memeriksa sesi dan status verifikasi Host.",
      });
    }
  };
}
