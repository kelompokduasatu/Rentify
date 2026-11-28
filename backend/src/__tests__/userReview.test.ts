import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import express from "express";
import {
  determineReviewContext,
  formatReviewItem,
  isReviewReceivedByUser,
  parseUserId,
} from "../lib/reviewHelpers";
import { createReviewSchema, reviewRoutes } from "../routes/reviewRoutes";
import { updateProfileSchema, userRoutes } from "../routes/userRoutes";

describe("reviewHelpers", () => {
  it("parseUserId mem-parsing ID valid dan menolak ID kosong/karakter ilegal", () => {
    assert.equal(parseUserId("cm3abc123_xyz-1"), "cm3abc123_xyz-1");
    assert.equal(parseUserId(["user_1", "user_2"]), "user_1");

    assert.equal(parseUserId(undefined), null);
    assert.equal(parseUserId(""), null);
    assert.equal(parseUserId("   "), null);
    assert.equal(parseUserId("bad!id"), null);
    assert.equal(parseUserId("user id"), null);
    assert.equal(parseUserId("a".repeat(65)), null);
  });

  it("determineReviewContext memvalidasi status COMPLETED dan arah ulasan Guest/Host", () => {
    const guestCtx = determineReviewContext({
      reviewerId: "guest-1",
      bookingStatus: "COMPLETED",
      guestId: "guest-1",
      hostId: "host-1",
    });
    assert.deepEqual(guestCtx, {
      ok: true,
      direction: "GUEST_TO_HOST",
      targetUserId: "host-1",
    });

    const hostCtx = determineReviewContext({
      reviewerId: "host-1",
      bookingStatus: "COMPLETED",
      guestId: "guest-1",
      hostId: "host-1",
    });
    assert.deepEqual(hostCtx, {
      ok: true,
      direction: "HOST_TO_GUEST",
      targetUserId: "guest-1",
    });

    const outsiderCtx = determineReviewContext({
      reviewerId: "other-user",
      bookingStatus: "COMPLETED",
      guestId: "guest-1",
      hostId: "host-1",
    });
    assert.equal(outsiderCtx.ok, false);
    if (!outsiderCtx.ok) assert.equal(outsiderCtx.statusCode, 403);

    for (const status of ["PENDING", "CONFIRMED", "ONGOING", "CANCELLED"]) {
      const notCompleted = determineReviewContext({
        reviewerId: "guest-1",
        bookingStatus: status,
        guestId: "guest-1",
        hostId: "host-1",
      });
      assert.equal(notCompleted.ok, false);
      if (!notCompleted.ok) assert.equal(notCompleted.statusCode, 409);
    }
  });

  it("isReviewReceivedByUser dan formatReviewItem membedakan ulasan diterima Host vs Guest", () => {
    const guestReview = {
      id: 10,
      booking_id: 99,
      reviewer_id: "guest-1",
      rating: 5,
      testimoni: "Mobil sangat bersih dan nyaman.",
      createdAt: new Date("2026-11-28T00:00:00.000Z"),
      reviewer: { id: "guest-1", name: "Budi", image: null },
      booking: {
        id: 99,
        guest_id: "guest-1",
        vehicle: {
          id: 7,
          merk_model: "Honda HR-V",
          foto_url: "/hrv.webp",
          host_id: "host-1",
        },
      },
    };

    assert.equal(isReviewReceivedByUser(guestReview, "host-1"), true);
    assert.equal(isReviewReceivedByUser(guestReview, "guest-1"), false);

    const formatted = formatReviewItem(guestReview);
    assert.equal(formatted.direction, "GUEST_TO_HOST");
    assert.equal(formatted.targetUserId, "host-1");
    assert.equal(formatted.vehicle.id, 7);
  });
});

describe("user & review Zod schemas", () => {
  it("memvalidasi updateProfileSchema dan createReviewSchema", () => {
    assert.equal(
      updateProfileSchema.safeParse({
        name: "Rakan Hendian",
        phone: "081234567890",
        image: "/hrv.webp",
      }).success,
      true
    );
    assert.equal(
      updateProfileSchema.safeParse({ image: "javascript:alert(1)" }).success,
      false
    );
    assert.equal(updateProfileSchema.safeParse({ name: "A" }).success, false);

    assert.equal(
      createReviewSchema.safeParse({
        booking_id: 1,
        rating: 5,
        testimoni: "Pelayanan host sangat ramah!",
      }).success,
      true
    );
    assert.equal(
      createReviewSchema.safeParse({
        booking_id: 1,
        rating: 6,
        testimoni: "Pelayanan host sangat ramah!",
      }).success,
      false
    );
    assert.equal(
      createReviewSchema.safeParse({
        booking_id: 1,
        rating: 4,
        testimoni: "ok",
      }).success,
      false
    );
  });
});

describe("userRoutes & reviewRoutes HTTP guards", () => {
  let unauthServer: http.Server;
  let unauthBaseUrl = "";

  let authServer: http.Server;
  let authBaseUrl = "";

  before(async () => {
    const unauthApp = express();
    unauthApp.use(express.json());
    unauthApp.use("/api/users", userRoutes);
    unauthApp.use("/api/reviews", reviewRoutes);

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
    authApp.use("/api/users", userRoutes);
    authApp.use("/api/reviews", reviewRoutes);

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

  it("Endpoint terproteksi mengembalikan 401 tanpa sesi login dan endpoint publik memvalidasi parameter 400", async () => {
    const rProfile = await fetch(`${unauthBaseUrl}/api/users/profile`);
    assert.equal(rProfile.status, 401);

    const rPatch = await fetch(`${unauthBaseUrl}/api/users/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Baru" }),
    });
    assert.equal(rPatch.status, 401);

    const rPostReview = await fetch(`${unauthBaseUrl}/api/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ booking_id: 1, rating: 5, testimoni: "Mantap sekali!" }),
    });
    assert.equal(rPostReview.status, 401);

    const rBadPublic1 = await fetch(`${unauthBaseUrl}/api/users/bad!id/public`);
    assert.equal(rBadPublic1.status, 400);

    const rBadPublic2 = await fetch(`${unauthBaseUrl}/api/users/bad!id`);
    assert.equal(rBadPublic2.status, 400);

    const rBadReviews1 = await fetch(`${unauthBaseUrl}/api/reviews?vehicle_id=abc`);
    assert.equal(rBadReviews1.status, 400);

    const rBadReviews2 = await fetch(`${unauthBaseUrl}/api/reviews?user_id=bad!id`);
    assert.equal(rBadReviews2.status, 400);
  });

  it("Validasi input mengembalikan 400 sebelum menyentuh DB saat sesi aktif", async () => {
    const rEmptyPatch = await fetch(`${authBaseUrl}/api/users/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(rEmptyPatch.status, 400);

    const rShortName = await fetch(`${authBaseUrl}/api/users/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A" }),
    });
    assert.equal(rShortName.status, 400);

    const rUnsafeImage = await fetch(`${authBaseUrl}/api/users/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: "javascript:alert(1)" }),
    });
    assert.equal(rUnsafeImage.status, 400);

    const rBadRating0 = await fetch(`${authBaseUrl}/api/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        booking_id: 1,
        rating: 0,
        testimoni: "Bagus sekali!",
      }),
    });
    assert.equal(rBadRating0.status, 400);

    const rBadRating6 = await fetch(`${authBaseUrl}/api/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        booking_id: 1,
        rating: 6,
        testimoni: "Bagus sekali!",
      }),
    });
    assert.equal(rBadRating6.status, 400);

    const rShortTestimoni = await fetch(`${authBaseUrl}/api/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        booking_id: 1,
        rating: 5,
        testimoni: "ok",
      }),
    });
    assert.equal(rShortTestimoni.status, 400);

    const rBadBookingId = await fetch(`${authBaseUrl}/api/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        booking_id: -1,
        rating: 5,
        testimoni: "Bagus sekali!",
      }),
    });
    assert.equal(rBadBookingId.status, 400);
  });
});
