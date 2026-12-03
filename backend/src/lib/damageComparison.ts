import { z } from "zod/v4";

const angle = z.enum(["FRONT", "REAR", "LEFT", "RIGHT", "INTERIOR"]);
const summary = z.string().trim().min(1).max(240);
const finding = z.object({
  area: z.string().trim().min(1).max(80),
  type: z.enum(["SCRATCH", "DENT", "CRACK", "BROKEN_PART", "OTHER"]),
  evidence: z.string().trim().min(1).max(240),
}).strict();

export const damageComparisonSchema = z.discriminatedUnion("status", [
  z.object({
    angle,
    status: z.literal("POSSIBLE_NEW_DAMAGE"),
    summary,
    findings: z.array(finding).min(1).max(5),
  }).strict(),
  z.object({
    angle,
    status: z.literal("NO_VISIBLE_CHANGE"),
    summary,
    findings: z.tuple([]),
  }).strict(),
  z.object({
    angle,
    status: z.literal("INSUFFICIENT_EVIDENCE"),
    summary,
    reason: z.enum(["POOR_IMAGE_QUALITY", "VIEW_MISMATCH", "INSUFFICIENT_OVERLAP", "AMBIGUOUS_CHANGE"]),
    findings: z.tuple([]),
  }).strict(),
]);

export type DamageComparison = z.infer<typeof damageComparisonSchema>;
