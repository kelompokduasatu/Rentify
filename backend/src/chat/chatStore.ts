import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import type { ToolLogEntry, VehicleCard } from "./types";

/** Penyimpanan sesi dan pesan chatbot di PostgreSQL. */

export async function createChatSession(owner: {
  userId: string | null;
  anonTokenHash: string | null;
}) {
  return prisma.chatSession.create({
    data: { userId: owner.userId, anonTokenHash: owner.anonTokenHash },
    select: { id: true, userId: true, anonTokenHash: true },
  });
}

export async function findChatSession(id: string) {
  return prisma.chatSession.findUnique({
    where: { id },
    select: { id: true, userId: true, anonTokenHash: true },
  });
}

/** N pesan USER/ASSISTANT terakhir, urut kronologis, untuk dikirim ke LLM. */
export async function loadHistory(sessionId: string, limit: number) {
  const rows = await prisma.chatMessage.findMany({
    where: { sessionId, role: { in: ["USER", "ASSISTANT"] } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { role: true, content: true },
  });
  return rows.reverse().map((r) => ({
    role: r.role === "USER" ? ("user" as const) : ("assistant" as const),
    content: r.content,
  }));
}

export async function countUserMessages(sessionId: string) {
  return prisma.chatMessage.count({ where: { sessionId, role: "USER" } });
}

export async function saveUserMessage(sessionId: string, content: string) {
  await prisma.$transaction([
    prisma.chatMessage.create({ data: { sessionId, role: "USER", content } }),
    prisma.chatSession.update({ where: { id: sessionId }, data: { updatedAt: new Date() } }),
  ]);
}

export async function saveAssistantTurn(params: {
  sessionId: string;
  messageId: string;
  text: string;
  cards: VehicleCard[];
  toolLog: ToolLogEntry[];
  provider: string;
  model: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
}) {
  const toolRows = params.toolLog.map((t) => ({
    sessionId: params.sessionId,
    role: "TOOL" as const,
    content: "",
    toolName: t.name,
    toolPayload: { args: t.args, result: t.result } as Prisma.InputJsonValue,
  }));

  await prisma.$transaction([
    ...(toolRows.length > 0 ? [prisma.chatMessage.createMany({ data: toolRows })] : []),
    prisma.chatMessage.create({
      data: {
        id: params.messageId,
        sessionId: params.sessionId,
        role: "ASSISTANT",
        content: params.text,
        toolPayload:
          params.cards.length > 0
            ? ({ cards: params.cards } as unknown as Prisma.InputJsonValue)
            : undefined,
        provider: params.provider,
        model: params.model,
        latencyMs: params.latencyMs,
        tokensIn: params.tokensIn,
        tokensOut: params.tokensOut,
      },
    }),
  ]);
}

/** Riwayat untuk ditampilkan ulang di widget (tanpa pesan TOOL). */
export async function getSessionTranscript(sessionId: string) {
  const rows = await prisma.chatMessage.findMany({
    where: { sessionId, role: { in: ["USER", "ASSISTANT"] } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      role: true,
      content: true,
      toolPayload: true,
      createdAt: true,
      feedback: { select: { rating: true } },
    },
  });
  return rows.map((r) => {
    const payload = r.toolPayload as { cards?: VehicleCard[] } | null;
    return {
      id: r.id,
      role: r.role === "USER" ? "user" : "assistant",
      content: r.content,
      cards: payload?.cards ?? [],
      feedback: r.feedback?.rating ?? null,
      createdAt: r.createdAt,
    };
  });
}

export async function findMessageWithSession(messageId: string) {
  return prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: {
      id: true,
      role: true,
      session: { select: { id: true, userId: true, anonTokenHash: true } },
    },
  });
}

export async function upsertFeedback(messageId: string, rating: -1 | 1, comment: string | null) {
  return prisma.chatFeedback.upsert({
    where: { messageId },
    create: { messageId, rating, comment },
    update: { rating, comment, createdAt: new Date() },
    select: { messageId: true, rating: true, comment: true },
  });
}
