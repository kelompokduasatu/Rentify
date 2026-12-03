"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import VehiclePhoto from "@/components/VehiclePhoto";
import {
  ChatRequestError,
  loadChatSession,
  sendFeedback,
  streamChat,
  type ChatVehicleCard,
} from "@/lib/chat";
import { rupiah } from "@/lib/format";
import { readSession, type SessionUser } from "@/lib/session";
import { vehiclePhotoUrl } from "@/lib/vehicle-photo-url";

/** Halaman tanpa chatbot: login (/) dan register. */
const HIDDEN_PATHS = new Set(["/", "/register"]);
const MAX_LENGTH = 1000;
const EXAMPLES = [
  "Gimana cara batalin pesanan?",
  "Cariin mobil buat 6 orang di Jogja, budget 700 ribu sehari",
  "Apa saja metode pembayarannya?",
];

interface ChatEntry {
  key: string;
  role: "user" | "assistant";
  text: string;
  cards: ChatVehicleCard[];
  messageId?: string;
  /** Menunggu token pertama. */
  pending?: boolean;
  /** Jawaban selesai dan tersimpan, boleh diberi feedback. */
  complete?: boolean;
  error?: boolean;
  feedback?: -1 | 1 | null;
}

let keySeq = 0;
const nextKey = () => `m${Date.now().toString(36)}${(keySeq++).toString(36)}`;

/** ID sesi chat disimpan per pengguna, supaya ganti akun tidak memuat percakapan akun lain. */
const sessionKey = (userId: string) => `rentify_chat_session:${userId}`;

function readStoredSession(userId: string): string | null {
  try {
    return window.localStorage.getItem(sessionKey(userId));
  } catch {
    return null;
  }
}

function storeSession(userId: string, sessionId: string | null) {
  try {
    if (sessionId) window.localStorage.setItem(sessionKey(userId), sessionId);
    else window.localStorage.removeItem(sessionKey(userId));
  } catch {
    // localStorage tidak tersedia (mode privat): sesi hanya bertahan di memori.
  }
}

/** LLM kadang menulis **tebal**; tampilkan sebagai teks biasa. */
function cleanText(text: string) {
  return text.replace(/\*\*(.+?)\*\*/g, "$1");
}

function friendlyError(error: unknown): string {
  if (error instanceof ChatRequestError) {
    if (error.status === 429 || error.status === 503 || error.status === 400) return error.message;
    return "Asisten sedang sibuk. Coba lagi sebentar atau cari langsung di katalog.";
  }
  return "Tidak bisa terhubung ke asisten. Periksa koneksi lalu coba lagi.";
}

function ChatIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </svg>
  );
}

function ThumbIcon({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 ${down ? "rotate-180" : ""}`} aria-hidden="true">
      <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Zm0 0 4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 18.3 21H7" />
    </svg>
  );
}

function VehicleCardView({ card }: { card: ChatVehicleCard }) {
  return (
    <article className="flex gap-3 overflow-hidden rounded-xl border border-[#EBEEEA] bg-white p-2">
      <div className="w-28 shrink-0 self-start overflow-hidden rounded-lg text-[11px]">
        <VehiclePhoto src={vehiclePhotoUrl(card.foto_url)} name={card.merk_model} />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-sm font-semibold leading-snug text-[#172525]">{card.merk_model}</h3>
        <p className="text-sm font-semibold text-[#0F5B5B]">
          {rupiah.format(card.harga_per_hari)}
          <span className="font-normal text-[#465454]">/hari</span>
        </p>
        <p className="text-xs text-[#465454]">
          {card.lokasi} · {card.kapasitas} orang · {card.transmisi === "AUTOMATIC" ? "Matic" : "Manual"} ·{" "}
          {card.averageRating !== null ? (
            <span>
              <span aria-hidden="true" className="text-[#D99A3D]">★</span> {card.averageRating.toLocaleString("id-ID")} ({card.reviewCount} ulasan)
            </span>
          ) : (
            "Belum ada ulasan"
          )}
        </p>
        {card.alasan && <p className="text-xs leading-relaxed text-[#172525]">{card.alasan}</p>}
        <Link
          href={`/vehicles/${card.id}`}
          className="inline-flex min-h-8 items-center text-sm font-semibold text-[#0F5B5B] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Lihat detail
        </Link>
      </div>
    </article>
  );
}

/**
 * Chatbot hanya untuk pengguna yang sudah login, dan tidak pernah tampil di
 * halaman login atau register. Status login dicek ulang setiap pindah halaman
 * dan saat tab kembali aktif, sama seperti Navbar.
 */
export default function ChatWidget() {
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    function refreshSession() {
      readSession(controller.signal)
        .then((current) => {
          if (!controller.signal.aborted) setUser(current);
        })
        .catch(() => {
          if (!controller.signal.aborted) setUser(null);
        });
    }
    refreshSession();
    window.addEventListener("focus", refreshSession);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refreshSession);
    };
  }, [pathname]);

  if (!user || HIDDEN_PATHS.has(pathname)) return null;
  // key: ganti akun berarti panel baru tanpa sisa percakapan akun sebelumnya.
  return <ChatPanel key={user.id} userId={user.id} />;
}

function ChatPanel({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [waitingFirstToken, setWaitingFirstToken] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const sessionRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries, open]);

  useEffect(() => {
    if (open && !waitingFirstToken) inputRef.current?.focus();
  }, [open, waitingFirstToken]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function updateEntry(key: string, patch: (e: ChatEntry) => Partial<ChatEntry>) {
    setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...patch(e) } : e)));
  }

  async function openPanel() {
    setOpen(true);
    if (historyLoaded) return;
    setHistoryLoaded(true);
    const stored = readStoredSession(userId);
    if (!stored) return;
    sessionRef.current = stored;
    try {
      const messages = await loadChatSession(stored);
      setEntries(
        messages.map((m) => ({
          key: nextKey(),
          role: m.role,
          text: m.content,
          cards: m.cards ?? [],
          messageId: m.role === "assistant" ? m.id : undefined,
          complete: true,
          feedback: m.feedback,
        }))
      );
    } catch {
      // Sesi lama milik orang lain atau sudah tidak ada: mulai percakapan baru.
      sessionRef.current = null;
      storeSession(userId, null);
    }
  }

  function newConversation() {
    abortRef.current?.abort();
    sessionRef.current = null;
    storeSession(userId, null);
    setEntries([]);
    setBusy(false);
    setWaitingFirstToken(false);
  }

  async function send(rawText: string) {
    const text = rawText.trim().slice(0, MAX_LENGTH);
    if (!text || busy) return;

    const assistantKey = nextKey();
    setEntries((list) => [
      ...list,
      { key: nextKey(), role: "user", text, cards: [] },
      { key: assistantKey, role: "assistant", text: "", cards: [], pending: true },
    ]);
    setInput("");
    setBusy(true);
    setWaitingFirstToken(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const run = (sessionId: string | null) =>
      streamChat({
        message: text,
        sessionId,
        signal: controller.signal,
        onEvent: (event) => {
          switch (event.type) {
            case "meta":
              sessionRef.current = event.sessionId;
              storeSession(userId, event.sessionId);
              updateEntry(assistantKey, () => ({ messageId: event.messageId }));
              break;
            case "cards":
              updateEntry(assistantKey, () => ({ cards: event.vehicles }));
              break;
            case "token":
              setWaitingFirstToken(false);
              updateEntry(assistantKey, (e) => ({ text: e.text + event.text, pending: false }));
              break;
            case "revise":
              updateEntry(assistantKey, () => ({ text: event.text, pending: false }));
              break;
            case "done":
              updateEntry(assistantKey, () => ({ pending: false, complete: true }));
              break;
            case "error":
              updateEntry(assistantKey, (e) => ({
                pending: false,
                error: true,
                text: e.text ? `${e.text}\n\n${event.message}` : event.message,
              }));
              break;
          }
        },
      });

    try {
      try {
        await run(sessionRef.current);
      } catch (error) {
        // Sesi tersimpan sudah tidak berlaku: mulai sesi baru sekali.
        if (error instanceof ChatRequestError && (error.status === 403 || error.status === 404) && sessionRef.current) {
          sessionRef.current = null;
          storeSession(userId, null);
          await run(null);
        } else {
          throw error;
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      updateEntry(assistantKey, () => ({ pending: false, error: true, text: friendlyError(error) }));
    } finally {
      if (abortRef.current === controller) {
        setBusy(false);
        setWaitingFirstToken(false);
        abortRef.current = null;
      }
    }
  }

  async function giveFeedback(entry: ChatEntry, rating: -1 | 1) {
    if (!entry.messageId) return;
    const previous = entry.feedback ?? null;
    updateEntry(entry.key, () => ({ feedback: rating }));
    try {
      await sendFeedback(entry.messageId, rating);
    } catch {
      updateEntry(entry.key, () => ({ feedback: previous }));
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(input);
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => void openPanel()}
          className="fixed bottom-5 right-5 z-50 inline-flex h-14 items-center gap-2 rounded-full bg-[#0F5B5B] px-5 font-semibold text-white shadow-lg hover:bg-[#094444] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5B5B]"
          aria-label="Buka Asisten Rentify"
        >
          <ChatIcon />
          <span className="hidden sm:inline">Tanya Asisten</span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Asisten Rentify"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[85vh] flex-col overflow-hidden rounded-t-2xl border border-[#EBEEEA] bg-[#F7F6F2] text-[#172525] shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[min(640px,calc(100vh-2.5rem))] sm:w-[400px] sm:rounded-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-[#EBEEEA] bg-white px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F2EF] text-[#0F5B5B]">
                <ChatIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Asisten Rentify</h2>
                <p className="text-xs text-[#465454]">Syarat sewa dan rekomendasi kendaraan</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={newConversation}
                  className="min-h-9 rounded-lg px-2 text-xs font-semibold text-[#0F5B5B] hover:bg-[#E8F2EF] focus-visible:outline-2"
                >
                  Percakapan baru
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup asisten"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#465454] hover:bg-[#E8F2EF] focus-visible:outline-2"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {entries.length === 0 && (
              <div className="space-y-3">
                <p className="rounded-xl bg-white p-3 text-sm leading-relaxed">
                  Halo! Saya bisa menjawab pertanyaan soal syarat dan proses sewa, atau mencarikan kendaraan yang cocok. Coba tanyakan:
                </p>
                <div className="flex flex-col items-start gap-2">
                  {EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => void send(example)}
                      className="rounded-full border border-[#0F5B5B] bg-white px-3 py-2 text-left text-sm text-[#0F5B5B] hover:bg-[#E8F2EF] focus-visible:outline-2"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {entries.map((entry) =>
              entry.role === "user" ? (
                <div key={entry.key} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-[#0F5B5B] px-3 py-2 text-sm text-white">
                    {entry.text}
                  </p>
                </div>
              ) : (
                <div key={entry.key} className="space-y-2">
                  {entry.cards.length > 0 && (
                    <div className="grid gap-2">
                      {entry.cards.map((card) => (
                        <VehicleCardView key={card.id} card={card} />
                      ))}
                    </div>
                  )}
                  {entry.pending ? (
                    <p className="text-sm italic text-[#465454]">Asisten sedang mengetik...</p>
                  ) : (
                    <p
                      className={`max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-sm px-3 py-2 text-sm leading-relaxed ${
                        entry.error ? "bg-[#FBEDEA] text-[#A33D36]" : "bg-white text-[#172525]"
                      }`}
                    >
                      {cleanText(entry.text)}
                    </p>
                  )}
                  {entry.complete && entry.messageId && !entry.error && (
                    <div className="flex items-center gap-1 text-[#465454]">
                      <button
                        type="button"
                        onClick={() => void giveFeedback(entry, 1)}
                        aria-label="Jawaban membantu"
                        aria-pressed={entry.feedback === 1}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#E8F2EF] focus-visible:outline-2 ${entry.feedback === 1 ? "bg-[#E8F2EF] text-[#0F5B5B]" : ""}`}
                      >
                        <ThumbIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => void giveFeedback(entry, -1)}
                        aria-label="Jawaban kurang membantu"
                        aria-pressed={entry.feedback === -1}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#E8F2EF] focus-visible:outline-2 ${entry.feedback === -1 ? "bg-[#FBEDEA] text-[#A33D36]" : ""}`}
                      >
                        <ThumbIcon down />
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          <form onSubmit={onSubmit} className="border-t border-[#EBEEEA] bg-white px-3 pb-3 pt-2">
            <div className="flex items-end gap-2">
              <label htmlFor="rentify-chat-input" className="sr-only">
                Tulis pesan untuk asisten
              </label>
              <textarea
                id="rentify-chat-input"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_LENGTH))}
                onKeyDown={onKeyDown}
                disabled={waitingFirstToken}
                rows={1}
                maxLength={MAX_LENGTH}
                placeholder={waitingFirstToken ? "Asisten sedang mengetik..." : "Tulis pertanyaanmu..."}
                className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-[#D8DFDA] bg-white px-3 py-2.5 text-sm text-[#172525] placeholder:text-[#71807A] focus:border-[#0F5B5B] focus:outline-none disabled:bg-[#F7F6F2]"
              />
              <button
                type="submit"
                disabled={busy || input.trim().length === 0}
                aria-label="Kirim pesan"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F5B5B] text-white hover:bg-[#094444] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:bg-[#D8DFDA] disabled:text-[#71807A]"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#465454]">Jangan tulis data pribadi di sini.</p>
          </form>
        </section>
      )}
    </>
  );
}
