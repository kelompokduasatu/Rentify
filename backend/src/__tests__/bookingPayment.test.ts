import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import express from "express";
import {
  calculateRentalDurationDays,
  calculateTotalPrice,
  canTransitionBookingStatus,
  hasDateRangeOverlap,
  parseDateOnlyUtc,
} from "../lib/bookingHelpers";
import { MAX_PG_INT4 } from "../lib/vehicleHelpers";
import {
  bookingRoutes,
  createBookingSchema,
  listBookingsQuerySchema,
  updateBookingStatusSchema,
} from "../routes/bookingRoutes";
import {
  paymentRoutes,
  simulatePaymentSchema,
} from "../routes/paymentRoutes";

describe("bookingHelpers", () => {
  it("parseDateOnlyUtc mem-parsing tanggal YYYY-MM-DD valid dan menolak tanggal kalender invalid", () => {
    const valid = parseDateOnlyUtc("2026-12-01");
    assert.ok(valid instanceof Date);
    assert.equal(valid.toISOString(), "2026-12-01T00:00:00.000Z");

    assert.equal(parseDateOnlyUtc("2026-02-30"), null);
    assert.equal(parseDateOnlyUtc("2026-13-01"), null);
    assert.equal(parseDateOnlyUtc("01-12-2026"), null);
    assert.equal(parseDateOnlyUtc(""), null);
  });

  it("calculateRentalDurationDays dan calculateTotalPrice menghitung durasi & tarif dengan aman", () => {
    const start = parseDateOnlyUtc("2026-12-01")!;
    const end = parseDateOnlyUtc("2026-12-04")!;
    const days = calculateRentalDurationDays(start, end);
    assert.equal(days, 3);

    assert.equal(calculateTotalPrice(350_000, 3), 1_050_000);
    assert.equal(calculateTotalPrice(0, 3), null);
    assert.equal(calculateTotalPrice(350_000, 0), null);
    assert.equal(calculateTotalPrice(MAX_PG_INT4, 2), null);
  });

  it("hasDateRangeOverlap mendeteksi bentrok tanggal dan mengizinkan jadwal berurutan", () => {
    const aStart = parseDateOnlyUtc("2026-12-05")!;
    const aEnd = parseDateOnlyUtc("2026-12-08")!;

    // Tumpang tindih
    assert.equal(
      hasDateRangeOverlap(
        aStart,
        aEnd,
        parseDateOnlyUtc("2026-12-07")!,
        parseDateOnlyUtc("2026-12-10")!
      ),
      true
    );

    // Berurutan tepat di batas selesai -> tidak bentrok
    assert.equal(
      hasDateRangeOverlap(
        aStart,
        aEnd,
        parseDateOnlyUtc("2026-12-08")!,
        parseDateOnlyUtc("2026-12-10")!
      ),
      false
    );
  });

  it("canTransitionBookingStatus menegakkan aturan peran dan transisi status", () => {
    // Guest boleh membatalkan PENDING/CONFIRMED
    assert.equal(
      canTransitionBookingStatus({
        currentStatus: "PENDING",
        nextStatus: "CANCELLED",
        isGuest: true,
        isHost: false,
        isAdmin: false,
      }).allowed,
      true
    );

    // Guest tidak boleh mengubah ke ONGOING atau COMPLETED
    const guestOngoing = canTransitionBookingStatus({
      currentStatus: "CONFIRMED",
      nextStatus: "ONGOING",
      isGuest: true,
      isHost: false,
      isAdmin: false,
    });
    assert.equal(guestOngoing.allowed, false);
    if (!guestOngoing.allowed) assert.equal(guestOngoing.statusCode, 403);

    // Host boleh mengubah CONFIRMED -> ONGOING -> COMPLETED
    assert.equal(
      canTransitionBookingStatus({
        currentStatus: "CONFIRMED",
        nextStatus: "ONGOING",
        isGuest: false,
        isHost: true,
        isAdmin: false,
      }).allowed,
      true
    );

    assert.equal(
      canTransitionBookingStatus({
        currentStatus: "ONGOING",
        nextStatus: "COMPLETED",
        isGuest: false,
        isHost: true,
        isAdmin: false,
      }).allowed,
      true
    );

    // Status final COMPLETED tidak bisa diubah lagi
    const fromCompleted = canTransitionBookingStatus({
      currentStatus: "COMPLETED",
      nextStatus: "CANCELLED",
      isGuest: false,
      isHost: true,
      isAdmin: true,
    });
    assert.equal(fromCompleted.allowed, false);
    if (!fromCompleted.allowed) assert.equal(fromCompleted.statusCode, 409);
  });
});

describe("booking & payment Zod schemas", () => {
  it("memvalidasi createBookingSchema, updateBookingStatusSchema, listBookingsQuerySchema, simulatePaymentSchema", () => {
    assert.equal(
      createBookingSchema.safeParse({
        vehicle_id: 1,
        tanggal_mulai: "2026-12-10",
        tanggal_selesai: "2026-12-12",
      }).success,
      true
    );
    assert.equal(
      createBookingSchema.safeParse({
        vehicle_id: -1,
        tanggal_mulai: "2026-12-10",
        tanggal_selesai: "2026-12-12",
      }).success,
      false
    );

    assert.equal(
      updateBookingStatusSchema.safeParse({ status_booking: "COMPLETED" })
        .success,
      true
    );
    assert.equal(
      updateBookingStatusSchema.safeParse({ status_booking: "PAID" }).success,
      false
    );

    assert.equal(
      listBookingsQuerySchema.safeParse({ role: "host", status: "CONFIRMED" })
        .success,
      true
    );
    assert.equal(
      listBookingsQuerySchema.safeParse({ role: "unknown" }).success,
      false
    );

    assert.equal(
      simulatePaymentSchema.safeParse({
        booking_id: 1,
        metode_pembayaran: "E_WALLET",
        outcome: "PAID",
      }).success,
      true
    );
    assert.equal(
      simulatePaymentSchema.safeParse({
        booking_id: 1,
        metode_pembayaran: "CRYPTO",
      }).success,
      false
    );
  });
});

describe("bookingRoutes & paymentRoutes HTTP guards", () => {
  let unauthServer: http.Server;
  let unauthBaseUrl = "";

  let authServer: http.Server;
  let authBaseUrl = "";

  before(async () => {
    const unauthApp = express();
    unauthApp.use(express.json());
    unauthApp.use("/api/bookings", bookingRoutes);
    unauthApp.use("/api/payments", paymentRoutes);

    await new Promise<void>((resolve) => {
      unauthServer = unauthApp.listen(0, "127.0.0.1", () => {
        const addr = unauthServer.address();
        if (addr && typeof addr !== "string") {
          unauthBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    const authApp = express();
    authApp.use(express.json());
    // Injeksi sesi dummy di res.locals.session agar requireAuth() lolos tanpa DB/Auth.js
    authApp.use((_req, res, next) => {
      res.locals.session = {
        user: {
          id: "user-guest-1",
          name: "Guest Test",
          email: "guest@rentify.test",
          role: "GUEST",
          verificationStatus: "VERIFIED",
        },
        expires: "2099-01-01T00:00:00.000Z",
      };
      next();
    });
    authApp.use("/api/bookings", bookingRoutes);
    authApp.use("/api/payments", paymentRoutes);

    await new Promise<void>((resolve) => {
      authServer = authApp.listen(0, "127.0.0.1", () => {
        const addr = authServer.address();
        if (addr && typeof addr !== "string") {
          authBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await Promise.all([
      new Promise<void>((resolve, reject) => {
        unauthServer.close((err) => (err ? reject(err) : resolve()));
      }),
      new Promise<void>((resolve, reject) => {
        authServer.close((err) => (err ? reject(err) : resolve()));
      }),
    ]);
  });

  it("Semua endpoint booking & payment mengembalikan 401 tanpa sesi login", async () => {
    const r1 = await fetch(`${unauthBaseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(r1.status, 401);

    const r2 = await fetch(`${unauthBaseUrl}/api/bookings`);
    assert.equal(r2.status, 401);

    const r3 = await fetch(`${unauthBaseUrl}/api/bookings/1`);
    assert.equal(r3.status, 401);

    const r4 = await fetch(`${unauthBaseUrl}/api/bookings/1/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status_booking: "CANCELLED" }),
    });
    assert.equal(r4.status, 401);

    const r5 = await fetch(`${unauthBaseUrl}/api/payments/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ booking_id: 1 }),
    });
    assert.equal(r5.status, 401);
  });

  it("Validasi input mengembalikan 400 sebelum menyentuh DB saat sesi aktif", async () => {
    // Tanggal tidak valid (2026-02-30)
    const rInvalidDate = await fetch(`${authBaseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicle_id: 1,
        tanggal_mulai: "2026-02-30",
        tanggal_selesai: "2026-03-02",
      }),
    });
    assert.equal(rInvalidDate.status, 400);

    // Tanggal di masa lalu
    const rPastDate = await fetch(`${authBaseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicle_id: 1,
        tanggal_mulai: "2020-01-01",
        tanggal_selesai: "2020-01-03",
      }),
    });
    assert.equal(rPastDate.status, 400);

    // tanggal_selesai <= tanggal_mulai
    const rSameDate = await fetch(`${authBaseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicle_id: 1,
        tanggal_mulai: "2099-05-10",
        tanggal_selesai: "2099-05-10",
      }),
    });
    assert.equal(rSameDate.status, 400);

    // Durasi > 90 hari
    const rTooLong = await fetch(`${authBaseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicle_id: 1,
        tanggal_mulai: "2099-01-01",
        tanggal_selesai: "2099-06-01",
      }),
    });
    assert.equal(rTooLong.status, 400);

    // GET /api/bookings?role=unknown
    const rBadRole = await fetch(`${authBaseUrl}/api/bookings?role=unknown`);
    assert.equal(rBadRole.status, 400);

    // GET /api/bookings/abc
    const rBadId = await fetch(`${authBaseUrl}/api/bookings/abc`);
    assert.equal(rBadId.status, 400);

    // PATCH /api/bookings/1/status dengan status invalid
    const rBadStatus = await fetch(`${authBaseUrl}/api/bookings/1/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status_booking: "PAID" }),
    });
    assert.equal(rBadStatus.status, 400);

    // POST /api/payments/simulate dengan payload invalid
    const rBadPayment = await fetch(`${authBaseUrl}/api/payments/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ booking_id: -1, metode_pembayaran: "CRYPTO" }),
    });
    assert.equal(rBadPayment.status, 400);
  });
});
