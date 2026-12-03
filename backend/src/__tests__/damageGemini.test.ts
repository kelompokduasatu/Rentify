import assert from "node:assert/strict";
import { it } from "node:test";
import { damageComparisonSchema } from "../lib/damageComparison";
import { createGeminiClient } from "../lib/gemini";

it("labels both photos and requests JSON from Gemini with the backend key", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.DAMAGE_GEMINI_MODEL;
  process.env.GEMINI_API_KEY = "test-only-key";
  process.env.DAMAGE_GEMINI_MODEL = "test-vision-model";
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.DAMAGE_GEMINI_MODEL;
    else process.env.DAMAGE_GEMINI_MODEL = previousModel;
  });

  const signal = new AbortController().signal;
  const result = { angle: "LEFT", status: "NO_VISIBLE_CHANGE", summary: "Panel terlihat sama.", findings: [] };
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: Parameters<typeof fetch>[0], request?: RequestInit) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/test-vision-model:generateContent");
    assert.ok(request);
    assert.equal(request.signal, signal);
    assert.equal(request.redirect, "error");
    assert.equal(new Headers(request.headers).get("x-goog-api-key"), "test-only-key");
    assert.ok(typeof request.body === "string");
    const body = JSON.parse(request.body);
    assert.deepEqual(body.systemInstruction.parts, [{ text: "Instruksi inspeksi" }]);
    assert.deepEqual(body.contents[0].parts, [
      { text: "Sudut: LEFT. Foto berikut berlabel CHECK_IN." },
      { inlineData: { mimeType: "image/webp", data: "AQ==" } },
      { text: "Foto berikut berlabel CHECK_OUT." },
      { inlineData: { mimeType: "image/webp", data: "Ag==" } },
    ]);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    assert.ok(body.generationConfig.responseJsonSchema.properties.status.enum.includes("INSUFFICIENT_EVIDENCE"));
    return Response.json({ candidates: [{
      finishReason: "STOP",
      content: { parts: [{ text: "Internal", thought: true }, { text: JSON.stringify(result) }] },
    }] });
  });

  const { comparePhotos } = await import("../scripts/damage-adapters/gemini.js");
  const raw = await comparePhotos({
    prompt: "Instruksi inspeksi",
    angle: "LEFT",
    checkIn: { mimeType: "image/webp", data: Buffer.from([1]) },
    checkOut: { mimeType: "image/webp", data: Buffer.from([2]) },
    signal,
  });
  assert.deepEqual(damageComparisonSchema.parse(JSON.parse(String(raw))), result);
  assert.equal(fetchMock.mock.callCount(), 1);
});

it("rejects HTTP errors and incomplete Gemini replies", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  const generateText = createGeminiClient("test-only-key");
  const request = {
    model: "test-vision-model",
    systemInstruction: "Instruksi inspeksi",
    parts: [{ text: "Foto" }],
    signal: new AbortController().signal,
  };
  await assert.rejects(generateText(request), /HTTP 429/);
  fetchMock.mock.mockImplementation(async () => Response.json({ candidates: [{
    finishReason: "MAX_TOKENS",
    content: { parts: [{ text: "{" }] },
  }] }));
  await assert.rejects(generateText(request), /respons lengkap/);
});
