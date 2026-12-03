import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getAuthSession } from "../lib/auth";
import {
  countUserMessages,
  createChatSession,
  findChatSession,
  findMessageWithSession,
  getSessionTranscript,
  loadHistory,
  saveAssistantTurn,
  saveUserMessage,
  upsertFeedback,
} from "../chat/chatStore";
import { CHAT_CONFIG } from "../chat/config";
import { getCachedAnswer, setCachedAnswer } from "../chat/faqCache";
import {
  canAccessSession,
  consumeChatRateLimit,
  consumeDailyQuota,
  createAnonToken,
  hashAnonToken,
  maskPersonalData,
} from "../chat/guardrails";
import { OrchestratorError, runTurn } from "../chat/orchestrator";
import { hasConfiguredProvider } from "../chat/providers/router";
import { getKnowledgeVersion } from "../chat/rag/retrieve";

/**
 * Chatbot asisten sewa (docs/chatbot/design-chatbot.md#kontrak-api).
 *
 * POST /api/chat                 -> SSE: meta, cards?, token*, done | error
 * GET  /api/chat/sessions/:id    -> riwayat sesi, hanya untuk pemiliknya
 * POST /api/chat/feedback        -> suka/tidak suka per jawaban
 */
export const chatRoutes = Router();

export const chatBodySchema = z.object({
  sessionId: z.string().trim().min(1).max(64).optional(),
  message: z
    .string()
    .trim()
    .min(CHAT_CONFIG.message.minLength)
    .max(CHAT_CONFIG.message.maxLength),
});

export const feedbackBodySchema = z.object({
  messageId: z.string().trim().min(1).max(64),
  rating: z.union([z.literal(-1), z.literal(1)]),
  comment: z.string().trim().max(CHAT_CONFIG.feedbackCommentMax).optional().nullable(),
});

const MESSAGES = {
  invalid: "Pesan tidak valid.",
  forbidden: "Sesi ini bukan milik Anda.",
  notFound: "Sesi tidak ditemukan.",
  rateLimited: "Terlalu banyak pesan. Coba lagi sebentar.",
  quota: "Kuota harian asisten sudah habis. Coba lagi besok atau cari langsung di katalog.",
  unavailable: "Asisten sedang sibuk. Coba lagi sebentar atau cari langsung di katalog.",
};

function sendError(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ success: false, code, message });
}

interface Requester {
  userId: string | null;
  anonToken: string | null;
  anonTokenHash: string | null;
}

async function identify(req: Request): Promise<Requester> {
  let userId: string | null = null;
  try {
    const session = await getAuthSession(req);
    userId = session?.user?.id ?? null;
  } catch {
    // Sesi tidak valid diperlakukan sebagai pengunjung anonim.
  }
  const raw = req.cookies?.[CHAT_CONFIG.anonCookieName];
  const anonToken = typeof raw === "string" && raw.length > 0 && raw.length <= 128 ? raw : null;
  return { userId, anonToken, anonTokenHash: anonToken ? hashAnonToken(anonToken) : null };
}

/**
 * Atribut cookie sesi anonim (fungsi murni). `Secure` hanya dipasang bila
 * koneksinya HTTPS: di deploy http://<IP> browser membuang cookie Secure,
 * sehingga chatbot lupa konteks di setiap pesan.
 */
export function anonCookieOptions(isHttps: boolean, sameSiteSetting: string | undefined) {
  const sameSiteNone = sameSiteSetting?.toLowerCase() === "none" && isHttps;
  return {
    httpOnly: true,
    // Lax cukup bila frontend dan backend satu situs (mis. localhost:3000 ->
    // localhost:4000, atau IP yang sama beda port). Beda domain di produksi:
    // CHAT_COOKIE_SAMESITE=none, dan wajib HTTPS.
    sameSite: sameSiteNone ? ("none" as const) : ("lax" as const),
    secure: isHttps,
    maxAge: CHAT_CONFIG.anonCookieMaxAgeMs,
    path: "/api/chat",
  };
}

function setAnonCookie(req: Request, res: Response, token: string) {
  if (process.env.CHAT_COOKIE_SAMESITE?.toLowerCase() === "none" && !req.secure) {
    console.warn("[chat] CHAT_COOKIE_SAMESITE=none butuh HTTPS; memakai Lax.");
  }
  res.cookie(
    CHAT_CONFIG.anonCookieName,
    token,
    anonCookieOptions(req.secure, process.env.CHAT_COOKIE_SAMESITE)
  );
}

function writeEvent(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/** Memecah jawaban menjadi potongan beberapa kata untuk event `token`. */
export function splitIntoTokens(text: string, wordsPerChunk = 4): string[] {
  const words = text.match(/\S+\s*|\s+/g) ?? [];
  const out: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerChunk) {
    out.push(words.slice(i, i + wordsPerChunk).join(""));
  }
  return out;
}

chatRoutes.post("/", async (req, res) => {
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, "INVALID_INPUT", MESSAGES.invalid);
    return;
  }

  const requester = await identify(req);

  if (!consumeChatRateLimit({ userId: requester.userId, ip: req.ip ?? "unknown" })) {
    sendError(res, 429, "RATE_LIMITED", MESSAGES.rateLimited);
    return;
  }

  if (!hasConfiguredProvider()) {
    console.error("[chat] Tidak ada API key LLM (GEMINI_API_KEY / GROQ_API_KEY) di backend/.env.");
    sendError(res, 503, "LLM_UNAVAILABLE", MESSAGES.unavailable);
    return;
  }

  let sessionId: string;
  try {
    if (parsed.data.sessionId) {
      const session = await findChatSession(parsed.data.sessionId);
      if (!session) {
        sendError(res, 404, "INVALID_INPUT", MESSAGES.notFound);
        return;
      }
      if (!canAccessSession(session, requester)) {
        sendError(res, 403, "INVALID_INPUT", MESSAGES.forbidden);
        return;
      }
      sessionId = session.id;
    } else {
      if (!consumeDailyQuota()) {
        sendError(res, 503, "QUOTA_EXHAUSTED", MESSAGES.quota);
        return;
      }
      let anonTokenHash: string | null = null;
      if (!requester.userId) {
        const token = createAnonToken();
        anonTokenHash = hashAnonToken(token);
        setAnonCookie(req, res, token);
      }
      const created = await createChatSession({ userId: requester.userId, anonTokenHash });
      sessionId = created.id;
    }

    if (parsed.data.sessionId && !consumeDailyQuota()) {
      sendError(res, 503, "QUOTA_EXHAUSTED", MESSAGES.quota);
      return;
    }
  } catch (error) {
    console.error("[POST /api/chat] sesi", error);
    sendError(res, 500, "INTERNAL", "Terjadi kesalahan pada server.");
    return;
  }

  // Masking sebelum dikirim ke LLM dan sebelum disimpan.
  const message = maskPersonalData(parsed.data.message);

  let history: Awaited<ReturnType<typeof loadHistory>>;
  let isFirstMessage: boolean;
  try {
    history = await loadHistory(sessionId, CHAT_CONFIG.normal.historyMessages);
    isFirstMessage = (await countUserMessages(sessionId)) === 0;
    await saveUserMessage(sessionId, message);
  } catch (error) {
    console.error("[POST /api/chat] riwayat", error);
    sendError(res, 500, "INTERNAL", "Terjadi kesalahan pada server.");
    return;
  }

  // ---- Stream dimulai: error berikutnya dikirim sebagai event `error`. ----
  const messageId = randomUUID();
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const abort = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 10_000);

  writeEvent(res, "meta", { sessionId, messageId });

  try {
    let knowledgeVersion: string | null = null;
    if (isFirstMessage) {
      knowledgeVersion = await getKnowledgeVersion().catch(() => null);
      const cached = knowledgeVersion ? getCachedAnswer(message, knowledgeVersion) : null;
      if (cached) {
        const started = Date.now();
        for (const chunk of splitIntoTokens(cached)) writeEvent(res, "token", { text: chunk });
        const latencyMs = Date.now() - started;
        await saveAssistantTurn({
          sessionId,
          messageId,
          text: cached,
          cards: [],
          toolLog: [],
          provider: "cache",
          model: "faq-cache",
          latencyMs,
          tokensIn: 0,
          tokensOut: 0,
        }).catch((e) => console.error("[POST /api/chat] simpan jawaban cache", e));
        writeEvent(res, "done", { provider: "cache", model: "faq-cache", latencyMs });
        return;
      }
    }

    const turn = await runTurn({ message, history, signal: abort.signal });
    if (abort.signal.aborted) return;

    if (turn.cards.length > 0) writeEvent(res, "cards", { vehicles: turn.cards });
    for (const chunk of splitIntoTokens(turn.text)) writeEvent(res, "token", { text: chunk });

    await saveAssistantTurn({
      sessionId,
      messageId,
      text: turn.text,
      cards: turn.cards,
      toolLog: turn.context.toolLog,
      provider: turn.provider,
      model: turn.model,
      latencyMs: turn.latencyMs,
      tokensIn: turn.tokensIn,
      tokensOut: turn.tokensOut,
    }).catch((e) => console.error("[POST /api/chat] simpan jawaban", e));

    // Cache hanya jawaban FAQ murni: pesan pertama, hanya search_knowledge.
    const onlyKnowledge =
      turn.context.toolLog.length > 0 &&
      turn.context.toolLog.every((t) => t.name === "search_knowledge");
    if (isFirstMessage && knowledgeVersion && onlyKnowledge && !turn.revised) {
      setCachedAnswer(message, knowledgeVersion, turn.text);
    }

    console.log(
      `[chat] ${turn.provider}/${turn.model} ${turn.latencyMs}ms, ` +
        `${turn.tokensIn}+${turn.tokensOut} token, ${turn.toolRounds} putaran tool, ${turn.cards.length} kartu`
    );
    writeEvent(res, "done", { provider: turn.provider, model: turn.model, latencyMs: turn.latencyMs });
  } catch (error) {
    if (abort.signal.aborted) return;
    if (!(error instanceof OrchestratorError)) console.error("[POST /api/chat]", error);
    writeEvent(res, "error", { code: "LLM_UNAVAILABLE", message: MESSAGES.unavailable });
  } finally {
    clearInterval(heartbeat);
    if (!res.writableEnded) res.end();
  }
});

chatRoutes.get("/sessions/:id", async (req, res) => {
  const requester = await identify(req);
  try {
    const session = await findChatSession(String(req.params.id).slice(0, 64));
    if (!session) {
      sendError(res, 404, "INVALID_INPUT", MESSAGES.notFound);
      return;
    }
    if (!canAccessSession(session, requester)) {
      sendError(res, 403, "INVALID_INPUT", MESSAGES.forbidden);
      return;
    }
    res.json({ success: true, sessionId: session.id, messages: await getSessionTranscript(session.id) });
  } catch (error) {
    console.error("[GET /api/chat/sessions/:id]", error);
    sendError(res, 500, "INTERNAL", "Terjadi kesalahan pada server.");
  }
});

chatRoutes.post("/feedback", async (req, res) => {
  const parsed = feedbackBodySchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, "INVALID_INPUT", "Feedback tidak valid.");
    return;
  }

  const requester = await identify(req);
  try {
    const message = await findMessageWithSession(parsed.data.messageId);
    if (!message || message.role !== "ASSISTANT") {
      sendError(res, 404, "INVALID_INPUT", "Jawaban tidak ditemukan.");
      return;
    }
    if (!canAccessSession(message.session, requester)) {
      sendError(res, 403, "INVALID_INPUT", MESSAGES.forbidden);
      return;
    }
    const comment = parsed.data.comment ? maskPersonalData(parsed.data.comment) : null;
    const feedback = await upsertFeedback(message.id, parsed.data.rating, comment);
    res.json({ success: true, feedback });
  } catch (error) {
    console.error("[POST /api/chat/feedback]", error);
    sendError(res, 500, "INTERNAL", "Terjadi kesalahan pada server.");
  }
});
