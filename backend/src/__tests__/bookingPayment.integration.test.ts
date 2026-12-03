import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { it } from "node:test";
import express from "express";

const databaseUrl = process.env.RENTIFY_TEST_DATABASE_URL;

it("persists booking, payment retry, and Host checkout through the HTTP routes", {
  skip: databaseUrl ? false : "Set RENTIFY_TEST_DATABASE_URL to a migrated test database.",
}, async (t) => {
  // Prisma is loaded after selecting the database for this test process.
  process.env.DATABASE_URL = databaseUrl!;
  const { prisma } = await import("../lib/prisma.js");
  const { bookingRoutes } = await import("../routes/bookingRoutes.js");
  const { paymentRoutes } = await import("../routes/paymentRoutes.js");

  const runId = randomUUID();
  const hostEmail = `host-${runId}@rentify.test`;
  const guestEmail = `guest-${runId}@rentify.test`;
  t.after(async () => {
    try {
      await prisma.user.deleteMany({ where: { email: { in: [hostEmail, guestEmail] } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const host = await prisma.user.create({ data: { email: hostEmail, role: "HOST", verificationStatus: "VERIFIED" } });
  const guest = await prisma.user.create({ data: { email: guestEmail, role: "GUEST", verificationStatus: "VERIFIED" } });
  const vehicle = await prisma.vehicle.create({ data: {
    host_id: host.id, merk_model: "Toyota Yaris Uji", harga_per_hari: 350_000,
    foto_url: "/yaris.webp", kapasitas: 5, lokasi: "Yogyakarta",
  } });

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const role = req.get("x-test-role");
    if (role === "guest") res.locals.session = { user: guest };
    if (role === "host") res.locals.session = { user: host };
    next();
  });
  app.use("/api/bookings", bookingRoutes);
  app.use("/api/payments", paymentRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function request(path: string, role: "guest" | "host", expectedStatus: number, options?: {
    method: "POST" | "PATCH";
    body: object;
  }) {
    const response = await fetch(`${base}${path}`, {
      method: options?.method,
      headers: { "x-test-role": role, "content-type": "application/json" },
      body: options && JSON.stringify(options.body),
      signal: AbortSignal.timeout(5_000),
    });
    const body = await response.json();
    assert.equal(response.status, expectedStatus, body.message);
    return body;
  }

  const date = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const { booking } = await request("/api/bookings", "guest", 201, {
    method: "POST", body: { vehicle_id: vehicle.id, tanggal_mulai: date(2), tanggal_selesai: date(4) },
  });
  assert.equal(booking.status_booking, "PENDING");
  assert.equal(booking.totalHarga, 700_000);
  const bookingPath = `/api/bookings/${booking.id}`;

  const pay = (outcome: "PAID" | "FAILED", status: number) => request("/api/payments/simulate", "guest", status, {
    method: "POST", body: { booking_id: booking.id, metode_pembayaran: "VIRTUAL_ACCOUNT", outcome },
  });
  await pay("FAILED", 402);
  const failed = await request(bookingPath, "guest", 200);
  assert.equal(failed.booking.status_booking, "PENDING");
  assert.equal(failed.booking.payment.status_pembayaran, "FAILED");

  await pay("PAID", 200);
  const confirmed = await request(bookingPath, "host", 200);
  assert.equal(confirmed.booking.status_booking, "CONFIRMED");
  assert.equal(confirmed.booking.payment.status_pembayaran, "PAID");
  assert.equal(confirmed.booking.payment.jumlah_bayar, 700_000);
  await pay("PAID", 409);

  const updateStatus = (role: "host" | "guest", status_booking: string, status: number) => request(`${bookingPath}/status`, role, status, {
    method: "PATCH", body: { status_booking },
  });
  await updateStatus("guest", "ONGOING", 403);
  assert.equal((await updateStatus("host", "ONGOING", 200)).booking.status_booking, "ONGOING");
  await updateStatus("host", "COMPLETED", 200);
  assert.equal((await request(bookingPath, "guest", 200)).booking.status_booking, "COMPLETED");
});
