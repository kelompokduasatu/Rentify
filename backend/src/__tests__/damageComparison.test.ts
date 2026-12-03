import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { damageComparisonSchema } from "../lib/damageComparison";

const sampleFinding = {
  area: "Bagian bawah pintu kiri depan",
  type: "SCRATCH",
  evidence: "Garis diagonal hanya tampak pada foto pengembalian.",
};

describe("damage comparison output contract", () => {
  it("accepts a localized possible change with visual evidence", () => {
    assert.ok(damageComparisonSchema.safeParse({
      angle: "LEFT",
      status: "POSSIBLE_NEW_DAMAGE",
      summary: "Ada indikasi goresan pada pintu kiri.",
      findings: [sampleFinding],
    }).success);
  });

  it("accepts a comparable pair and an inconclusive pair", () => {
    assert.ok(damageComparisonSchema.safeParse({
      angle: "FRONT",
      status: "NO_VISIBLE_CHANGE",
      summary: "Tidak tampak perubahan pada bagian yang sama-sama terlihat.",
      findings: [],
    }).success);
    assert.ok(damageComparisonSchema.safeParse({
      angle: "LEFT",
      status: "INSUFFICIENT_EVIDENCE",
      summary: "Sisi kendaraan berbeda sehingga panel yang sama tidak terlihat.",
      findings: [],
      reason: "VIEW_MISMATCH",
    }).success);
  });

  it("rejects unsupported angles and claims that conflict with the result", () => {
    const base = { angle: "LEFT", summary: "Contoh", findings: [] };
    for (const result of [
      { ...base, angle: "ROOF", status: "NO_VISIBLE_CHANGE" },
      { ...base, status: "POSSIBLE_NEW_DAMAGE" },
      { ...base, status: "INSUFFICIENT_EVIDENCE" },
      { ...base, status: "NO_VISIBLE_CHANGE", findings: [sampleFinding] },
      { ...base, status: "NO_VISIBLE_CHANGE", liability: "guest" },
      { ...base, status: "POSSIBLE_NEW_DAMAGE", findings: [{ ...sampleFinding, evidence: " " }] },
    ]) {
      assert.equal(damageComparisonSchema.safeParse(result).success, false);
    }
  });
});
