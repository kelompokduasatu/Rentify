import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { it } from "node:test";
import express from "express";
import { prisma } from "../lib/prisma";
import { conditionPhotoRoutes } from "../routes/conditionPhotoRoutes";

it("compares only complete photo pairs for the booking's Host after return", async (t) => {
  const settings = { DAMAGE_COMPARISON_ENABLED: "true", DAMAGE_GEMINI_MODEL: "test-vision", GEMINI_API_KEY: "test-only-key" };
  const previous = Object.fromEntries(Object.keys(settings).map((name) => [name, process.env[name]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  let booking = { id: 7, status_booking: "COMPLETED", vehicle: { host_id: "host" } };
  let hasCheckOut = true;
  let resultAngle = "LEFT";
  const findBooking = prisma.booking.findFirst;
  const findPhotos = prisma.conditionReport.findMany;
  const photosMock = t.mock.fn(async (_query: unknown) => [
    { tipe_laporan: "CHECK_IN", content_type: "image/jpeg", photo: Buffer.from([1]) },
    ...(hasCheckOut ? [{ tipe_laporan: "CHECK_OUT", content_type: "image/png", photo: Buffer.from([2]) }] : []),
  ]);
  prisma.booking.findFirst = (async () => booking) as unknown as typeof findBooking;
  prisma.conditionReport.findMany = photosMock as unknown as typeof findPhotos;
  t.after(() => {
    prisma.booking.findFirst = findBooking;
    prisma.conditionReport.findMany = findPhotos;
  });
  const invokeHttp = globalThis.fetch;
  const gemini = t.mock.method(globalThis, "fetch", async (_url: string, request: RequestInit) => {
    assert.ok(typeof request.body === "string");
    const parts = JSON.parse(request.body).contents[0].parts;
    assert.deepEqual(parts[1].inlineData, { mimeType: "image/jpeg", data: "AQ==" });
    assert.deepEqual(parts[3].inlineData, { mimeType: "image/png", data: "Ag==" });
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{
      text: JSON.stringify({ angle: resultAngle, status: "INSUFFICIENT_EVIDENCE", reason: "VIEW_MISMATCH", summary: "Sudut foto tidak sama.", findings: [] }),
    }] } }] });
  });

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const id = req.get("x-test-user");
    if (id) res.locals.session = { user: { id } };
    next();
  });
  app.use("/bookings/:id/condition-photos", conditionPhotoRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/bookings/7/condition-photos`;
  const compare = (user: string, angle = "LEFT") => invokeHttp(`${base}/compare/${angle}`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-test-user": user }, body: "{}",
  });

  assert.equal((await compare("guest")).status, 403);
  assert.equal((await compare("host", "INVALID")).status, 400);
  booking = { ...booking, status_booking: "ONGOING" };
  assert.equal((await compare("host")).status, 409);
  booking = { ...booking, status_booking: "COMPLETED" };
  hasCheckOut = false;
  assert.equal((await compare("host")).status, 409);
  assert.equal(gemini.mock.callCount(), 0);

  hasCheckOut = true;
  const result = await compare("host");
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.equal((await result.json()).comparison.reason, "VIEW_MISMATCH");
  assert.deepEqual(photosMock.mock.calls.at(-1)?.arguments[0], {
    where: { booking_id: 7, angle: "LEFT", tipe_laporan: { in: ["CHECK_IN", "CHECK_OUT"] } },
    select: { tipe_laporan: true, content_type: true, photo: true },
  });

  resultAngle = "RIGHT";
  assert.equal((await compare("host")).status, 502);
  process.env.DAMAGE_COMPARISON_ENABLED = "false";
  assert.equal((await compare("host")).status, 503);
  assert.equal(gemini.mock.callCount(), 2);
});
