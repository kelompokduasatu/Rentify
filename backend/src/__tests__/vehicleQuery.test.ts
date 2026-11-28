import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import express from "express";
import {
  buildVehicleOrderBy,
  buildVehicleWhereClause,
  parseVehicleListQuery,
  sortEnrichedVehiclesByRating,
} from "../lib/vehicleQuery";
import { vehicleRoutes } from "../routes/vehicleRoutes";

describe("vehicleQuery helpers", () => {
  it("parseVehicleListQuery memakai default saat query kosong", () => {
    const res = parseVehicleListQuery({});
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.deepEqual(res.data, {
      availableOnly: true,
      sortBy: "newest",
    });
  });

  it("parseVehicleListQuery mem-parsing search, alias q/lokasi/kapasitas, multi-select enum, harga, dan sortBy", () => {
    const res = parseVehicleListQuery({
      q: "Avanza",
      lokasi: "Yogyakarta",
      kategori: "mobil,motor",
      transmisi: ["automatic", "MANUAL"],
      minPrice: "200000",
      maxPrice: "600000",
      kapasitas: "5",
      availableOnly: "false",
      sortBy: "price_asc",
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.deepEqual(res.data, {
      search: "Avanza",
      city: "Yogyakarta",
      kategori: ["MOBIL", "MOTOR"],
      transmisi: ["AUTOMATIC", "MANUAL"],
      minPrice: 200000,
      maxPrice: 600000,
      minCapacity: 5,
      availableOnly: false,
      sortBy: "price_asc",
    });
  });

  it("parseVehicleListQuery menolak input invalid dan minPrice > maxPrice", () => {
    const badEnum = parseVehicleListQuery({ kategori: "PESAWAT" });
    assert.equal(badEnum.ok, false);

    const badPriceRange = parseVehicleListQuery({
      minPrice: "500000",
      maxPrice: "200000",
    });
    assert.equal(badPriceRange.ok, false);

    const badSort = parseVehicleListQuery({ sortBy: "random" });
    assert.equal(badSort.ok, false);

    const badCapacity = parseVehicleListQuery({ minCapacity: "0" });
    assert.equal(badCapacity.ok, false);
  });

  it("buildVehicleWhereClause dan buildVehicleOrderBy menyusun query Prisma dinamis", () => {
    const parsed = parseVehicleListQuery({
      search: "HR-V",
      city: "Sleman",
      kategori: "MOBIL",
      transmisi: "AUTOMATIC",
      minPrice: "300000",
      maxPrice: "500000",
      minCapacity: "4",
      sortBy: "price_desc",
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const where = buildVehicleWhereClause(parsed.data);
    assert.ok(Array.isArray(where.AND));
    assert.equal(where.AND.length, 7);

    assert.deepEqual(buildVehicleOrderBy("price_asc"), {
      harga_per_hari: "asc",
    });
    assert.deepEqual(buildVehicleOrderBy("price_desc"), {
      harga_per_hari: "desc",
    });
    assert.deepEqual(buildVehicleOrderBy("newest"), {
      createdAt: "desc",
    });
  });

  it("sortEnrichedVehiclesByRating mengurutkan rating tertinggi dan menempatkan null di akhir", () => {
    const sorted = sortEnrichedVehiclesByRating([
      {
        id: 1,
        averageRating: null,
        reviewCount: 0,
        createdAt: "2026-11-28T00:00:00.000Z",
      },
      {
        id: 2,
        averageRating: 4.5,
        reviewCount: 2,
        createdAt: "2026-11-27T00:00:00.000Z",
      },
      {
        id: 3,
        averageRating: 4.9,
        reviewCount: 1,
        createdAt: "2026-11-26T00:00:00.000Z",
      },
      {
        id: 4,
        averageRating: 4.5,
        reviewCount: 5,
        createdAt: "2026-11-25T00:00:00.000Z",
      },
    ]);

    assert.deepEqual(
      sorted.map((x) => x.id),
      [3, 4, 2, 1]
    );
  });
});

describe("GET /api/vehicles query validation HTTP", () => {
  let server: http.Server;
  let baseUrl = "";

  before(async () => {
    const app = express();
    app.use("/api/vehicles", vehicleRoutes);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr !== "string") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("Mengembalikan 400 untuk parameter filter/sort tidak valid tanpa menyentuh DB", async () => {
    const r1 = await fetch(`${baseUrl}/api/vehicles?kategori=PESAWAT`);
    assert.equal(r1.status, 400);

    const r2 = await fetch(`${baseUrl}/api/vehicles?transmisi=CVT`);
    assert.equal(r2.status, 400);

    const r3 = await fetch(
      `${baseUrl}/api/vehicles?minPrice=500000&maxPrice=200000`
    );
    assert.equal(r3.status, 400);

    const r4 = await fetch(`${baseUrl}/api/vehicles?sortBy=invalid`);
    assert.equal(r4.status, 400);
  });
});
