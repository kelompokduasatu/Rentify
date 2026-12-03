import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod/v4";
import { damageComparisonSchema, type DamageComparison } from "../lib/damageComparison";

const casesSchema = z.array(z.object({
  id: z.string().min(1),
  checkIn: z.string().endsWith(".webp"),
  checkOut: z.string().endsWith(".webp"),
  expected: damageComparisonSchema,
})).nonempty();

type EvaluationCase = z.infer<typeof casesSchema>[number];
type ImageInput = { mimeType: "image/webp"; data: Buffer };
export type ComparePhotos = (input: {
  prompt: string;
  angle: DamageComparison["angle"];
  checkIn: ImageInput;
  checkOut: ImageInput;
  signal: AbortSignal;
}) => Promise<unknown>;

function expectedLabels(result: DamageComparison) {
  return {
    angle: result.angle,
    status: result.status,
    ...(result.status === "INSUFFICIENT_EVIDENCE" && { reason: result.reason }),
    ...(result.status === "POSSIBLE_NEW_DAMAGE" && {
      findingTypes: [...new Set(result.findings.map((finding) => finding.type))].sort(),
    }),
  };
}

function evaluateResponse(raw: unknown, expected: DamageComparison) {
  let decoded = raw;
  if (typeof raw === "string") {
    try {
      decoded = JSON.parse(raw);
    } catch {
      return { passed: false, errors: ["Respons bukan JSON yang valid."] };
    }
  }
  const validated = damageComparisonSchema.safeParse(decoded);
  if (!validated.success) {
    return {
      passed: false,
      errors: validated.error.issues.map((issue) => `${issue.path.join(".") || "respons"}: ${issue.code}`),
    };
  }
  const actual = validated.data;
  const wanted = expectedLabels(expected);
  const received = expectedLabels(actual);
  const errors = (["angle", "status", "reason", "findingTypes"] as const)
    .filter((field) => JSON.stringify(wanted[field]) !== JSON.stringify(received[field]))
    .map((field) => `Nilai ${field} berbeda dari acuan.`);
  return { passed: errors.length === 0, errors, actual };
}

async function evaluateCase(sample: EvaluationCase, prompt: string, timeoutMs: number, compare?: ComparePhotos) {
  const repo = resolve(__dirname, "../../..");
  const [checkIn, checkOut] = await Promise.all([
    readFile(resolve(repo, sample.checkIn)),
    readFile(resolve(repo, sample.checkOut)),
  ]);
  const expected = expectedLabels(sample.expected);
  let raw: unknown = sample.expected;
  if (compare) {
    try {
      raw = await compare({
        prompt,
        angle: expected.angle,
        checkIn: { mimeType: "image/webp", data: checkIn },
        checkOut: { mimeType: "image/webp", data: checkOut },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return { id: sample.id, expected, passed: false, errors: ["Adapter gagal menghasilkan respons."] };
    }
  }
  return { id: sample.id, expected, ...evaluateResponse(raw, sample.expected) };
}

async function main(args: string[]) {
  const replay = args.length === 1 && args[0] === "--replay";
  let compare: ComparePhotos | undefined;
  if (!replay) {
    if (args.length !== 2 || args[0] !== "--adapter" || !args[1]) {
      throw new Error("Gunakan --replay atau --adapter <path-ke-modul>.");
    }
    const adapter = await import(pathToFileURL(resolve(args[1])).href);
    if (typeof adapter.comparePhotos !== "function") {
      throw new Error("Adapter harus mengekspor fungsi comparePhotos.");
    }
    compare = adapter.comparePhotos;
  }
  const timeoutMs = Number(process.env.DAMAGE_EVAL_TIMEOUT_MS ?? 30_000);
  if (!replay && (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647)) {
    throw new Error("DAMAGE_EVAL_TIMEOUT_MS harus berupa durasi milidetik yang valid.");
  }

  const docs = resolve(__dirname, "../../../docs/damage-comparison");
  const [caseFile, promptFile] = await Promise.all([
    readFile(resolve(docs, "cases.json"), "utf8"),
    readFile(resolve(docs, "prompt.md"), "utf8"),
  ]);
  const cases = casesSchema.parse(JSON.parse(caseFile));
  const prompt = promptFile.split(/^## Prompt sistem\r?$/m)[1]?.split(/^## Contoh respons\r?$/m)[0]?.trim();
  if (!prompt) throw new Error("Bagian prompt sistem tidak ditemukan.");

  const results: Awaited<ReturnType<typeof evaluateCase>>[] = [];
  for (const sample of cases) {
    results.push(await evaluateCase(sample, prompt, timeoutMs, compare));
  }
  const passed = results.filter((result) => result.passed).length;
  console.log(JSON.stringify({
    mode: replay ? "reference-replay" : "adapter",
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  }, null, 2));
  if (passed !== results.length) process.exitCode = 1;
}

void main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof Error ? error.message : "Evaluasi gagal dijalankan.");
  process.exitCode = 1;
});
