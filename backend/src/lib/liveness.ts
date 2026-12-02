import crypto from "crypto";

export const LIVENESS_CHALLENGES = [
  "BLINK",
  "SMILE",
  "OPEN_MOUTH",
  "TURN_LEFT",
  "TURN_RIGHT",
] as const;

export type LivenessChallengeType = (typeof LIVENESS_CHALLENGES)[number];

export interface LivenessStreamData {
  imageBase64?: string;
  sessionData?: unknown;
}

export interface LivenessSessionVerificationInput {
  sessionId: string;
  completedChallenges: LivenessChallengeType[];
  durationMs: number;
  confidence?: number;
}

export interface LivenessVerificationResult {
  valid: boolean;
  status: "VALID" | "INVALID";
  confidence: number;
  provider: "DUMMY_PLACEHOLDER" | "MEDIAPIPE_FACE_LANDMARKER";
  verifiedAt: string;
}

export interface LivenessTokenPayload {
  status: "VALID";
  iat: number;
  exp: number;
  nonce: string;
}

interface LivenessSessionRecord {
  sessionId: string;
  challenges: LivenessChallengeType[];
  createdAt: number;
  expiresAt: number;
}

const LIVENESS_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 menit
const LIVENESS_SESSION_TTL_MS = 5 * 60 * 1000; // 5 menit
const MOCK_DELAY_MS = 1000; // ~1 detik simulasi pemindaian biometrik

const SECONDARY_CHALLENGES: LivenessChallengeType[] = [
  "SMILE",
  "OPEN_MOUTH",
  "TURN_LEFT",
  "TURN_RIGHT",
];

const activeSessions = new Map<string, LivenessSessionRecord>();

function pruneExpiredSessions(now = Date.now()): void {
  for (const [id, session] of activeSessions.entries()) {
    if (now > session.expiresAt) {
      activeSessions.delete(id);
    }
  }
}

function getSecret(): string {
  return process.env.AUTH_SECRET ?? "rentify-dev-fallback-liveness-secret";
}

/**
 * Membuat sesi Active Face Liveness baru untuk MediaPipe Face Landmarker di browser.
 * Setiap sesi memiliki 2 tantangan acak (BLINK + 1 gerakan wajah/kepala lain) dengan TTL 5 menit.
 */
export async function createLivenessSession(): Promise<{
  sessionId: string;
  challenges: LivenessChallengeType[];
  expiresAt: string;
}> {
  const now = Date.now();
  pruneExpiredSessions(now);

  const secondary =
    SECONDARY_CHALLENGES[
      crypto.randomInt(0, SECONDARY_CHALLENGES.length)
    ] ?? "SMILE";

  const challenges: LivenessChallengeType[] =
    crypto.randomInt(0, 2) === 0 ? ["BLINK", secondary] : [secondary, "BLINK"];

  const sessionId = crypto.randomUUID();
  const expiresAt = now + LIVENESS_SESSION_TTL_MS;

  activeSessions.set(sessionId, {
    sessionId,
    challenges,
    createdAt: now,
    expiresAt,
  });

  return {
    sessionId,
    challenges,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

/**
 * Memverifikasi hasil Active Face Liveness dari MediaPipe (single-use per sessionId).
 */
export async function verifyFaceLivenessSession(
  input: LivenessSessionVerificationInput
): Promise<LivenessVerificationResult> {
  const now = Date.now();
  pruneExpiredSessions(now);

  const session = activeSessions.get(input.sessionId);
  if (!session) {
    return {
      valid: false,
      status: "INVALID",
      confidence: 0,
      provider: "MEDIAPIPE_FACE_LANDMARKER",
      verifiedAt: new Date(now).toISOString(),
    };
  }

  // Single-use: hapus sesi segera agar tidak bisa di-replay.
  activeSessions.delete(input.sessionId);

  const isExpired = now > session.expiresAt;
  const challengesMatch =
    input.completedChallenges.length === session.challenges.length &&
    input.completedChallenges.every(
      (challenge, idx) => challenge === session.challenges[idx]
    );
  const durationValid =
    input.durationMs >= 800 && input.durationMs <= LIVENESS_SESSION_TTL_MS;

  const isValid = !isExpired && challengesMatch && durationValid;
  const rawConfidence = input.confidence ?? (isValid ? 0.95 : 0);
  const confidence = Math.min(1, Math.max(0, rawConfidence));

  return {
    valid: isValid,
    status: isValid ? "VALID" : "INVALID",
    confidence: isValid ? confidence : 0,
    provider: "MEDIAPIPE_FACE_LANDMARKER",
    verifiedAt: new Date(now).toISOString(),
  };
}

/**
 * Fungsi modular verifikasi Face Liveness.
 * Saat ini menggunakan dummy placeholder yang mensimulasikan latensi pemindaian (~1 detik)
 * dan selalu mengembalikan status VALID.
 * Kedepannya isi fungsi ini dapat langsung diganti dengan pemanggilan SDK / API
 * Microsoft Azure Face Liveness tanpa mengubah kontrak di route.
 */
export async function verifyFaceLiveness(
  _streamData?: LivenessStreamData
): Promise<LivenessVerificationResult> {
  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

  return {
    valid: true,
    status: "VALID",
    confidence: 1.0,
    provider: "DUMMY_PLACEHOLDER",
    verifiedAt: new Date().toISOString(),
  };
}

/**
 * Menerbitkan token bukti liveness bertanda tangan HMAC-SHA256 (stateless)
 * setelah `verifyFaceLiveness()` menyatakan wajah valid.
 */
export function createLivenessToken(): { token: string; expiresAt: string } {
  const now = Date.now();
  const exp = now + LIVENESS_TOKEN_TTL_MS;

  const payload: LivenessTokenPayload = {
    status: "VALID",
    iat: now,
    exp,
    nonce: crypto.randomBytes(8).toString("hex"),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = crypto
    .createHmac("sha256", getSecret())
    .update(encodedPayload)
    .digest("base64url");

  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

/**
 * Memverifikasi keaslian dan masa berlaku `livenessToken` yang dikirim
 * saat `POST /api/auth/register`.
 */
export function verifyLivenessToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return false;

  const expectedSignature = crypto
    .createHmac("sha256", getSecret())
    .update(encodedPayload)
    .digest("base64url");

  const sigBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  if (
    sigBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
  ) {
    return false;
  }

  try {
    const raw = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const payload = JSON.parse(raw) as Partial<LivenessTokenPayload>;

    if (payload.status !== "VALID") return false;
    if (typeof payload.exp !== "number" || Date.now() > payload.exp) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}
