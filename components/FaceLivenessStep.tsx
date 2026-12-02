"use client";

import { useEffect, useRef, useState } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export type LivenessChallengeType =
  | "BLINK"
  | "SMILE"
  | "OPEN_MOUTH"
  | "TURN_LEFT"
  | "TURN_RIGHT";

export interface LivenessCompletionPayload {
  sessionId: string;
  completedChallenges: LivenessChallengeType[];
  durationMs: number;
  confidence: number;
}

interface FaceLivenessStepProps {
  sessionId: string;
  challenges: LivenessChallengeType[];
  onComplete: (payload: LivenessCompletionPayload) => Promise<void> | void;
  onError: (message: string) => void;
  onCancel: () => void;
}

const CHALLENGE_INSTRUCTIONS: Record<LivenessChallengeType, string> = {
  BLINK: "Kedipkan kedua mata Anda",
  SMILE: "Tersenyum lebar ke arah kamera",
  OPEN_MOUTH: "Buka mulut Anda sebentar",
  TURN_LEFT: "Tolehkan kepala sedikit ke kiri",
  TURN_RIGHT: "Tolehkan kepala sedikit ke kanan",
};

const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

function getBlendshapeScore(
  categories: Array<{ categoryName: string; score: number }> | undefined,
  name: string
): number {
  if (!categories) return 0;
  return categories.find((c) => c.categoryName === name)?.score ?? 0;
}

export default function FaceLivenessStep({
  sessionId,
  challenges,
  onComplete,
  onError,
  onCancel,
}: FaceLivenessStepProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);
  onCompleteRef.current = onComplete;
  onErrorRef.current = onError;

  const [currentStep, setCurrentStep] = useState(0);
  const [statusText, setStatusText] = useState("Memuat model deteksi wajah...");
  const [faceDetected, setFaceDetected] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let completed = false;
    let rafId: number | null = null;
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;

    const cleanupMedia = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (stream) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        stream = null;
      }
      if (landmarker) {
        landmarker.close();
        landmarker = null;
      }
    };

    async function init() {
      if (!navigator.mediaDevices?.getUserMedia) {
        onErrorRef.current(
          "Browser ini tidak mendukung akses kamera untuk verifikasi wajah."
        );
        return;
      }

      if (challenges.length === 0) {
        onErrorRef.current("Daftar tantangan verifikasi wajah kosong.");
        return;
      }

      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        try {
          landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
          });
        } catch {
          landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
          });
        }

        if (cancelled) {
          cleanupMedia();
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (cancelled) {
          cleanupMedia();
          return;
        }

        const video = videoRef.current;
        if (!video) {
          cleanupMedia();
          return;
        }

        video.srcObject = stream;
        await video.play();

        if (cancelled) {
          cleanupMedia();
          return;
        }

        setStatusText("Posisikan wajah Anda di dalam bingkai");

        const startedAt = Date.now();
        let lastVideoTime = -1;
        let stepIndex = 0;
        let blinkClosed = false;
        let consecutiveFrames = 0;
        let peakScore = 0;
        const challengeConfidences: number[] = [];

        const finishStep = () => {
          const clampedPeak = Math.min(0.99, Math.max(0.85, peakScore || 0.9));
          challengeConfidences.push(clampedPeak);
          blinkClosed = false;
          consecutiveFrames = 0;
          peakScore = 0;
          stepIndex += 1;

          if (stepIndex >= challenges.length) {
            completed = true;
            setStatusText("Tantangan berhasil! Memverifikasi...");
            const avgConfidence =
              challengeConfidences.reduce((sum, val) => sum + val, 0) /
              challengeConfidences.length;
            const durationMs = Math.max(800, Date.now() - startedAt);
            cleanupMedia();
            void onCompleteRef.current({
              sessionId,
              completedChallenges: challenges,
              durationMs,
              confidence: Number(avgConfidence.toFixed(3)),
            });
            return;
          }

          setCurrentStep(stepIndex);
          setStatusText("Tantangan berhasil!");
        };

        const tick = () => {
          if (cancelled || completed || !videoRef.current || !landmarker) return;

          const currentVideo = videoRef.current;
          if (
            currentVideo.readyState >= 2 &&
            currentVideo.currentTime !== lastVideoTime
          ) {
            lastVideoTime = currentVideo.currentTime;
            const result = landmarker.detectForVideo(
              currentVideo,
              performance.now()
            );

            const landmarks = result.faceLandmarks?.[0];
            const categories = result.faceBlendshapes?.[0]?.categories;

            if (!landmarks || !categories) {
              setFaceDetected(false);
              setStatusText("Posisikan wajah Anda di dalam bingkai");
              consecutiveFrames = 0;
              blinkClosed = false;
            } else {
              setFaceDetected(true);
              setStatusText("Wajah terdeteksi — ikuti instruksi");

              const activeChallenge = challenges[stepIndex];
              if (activeChallenge === "BLINK") {
                const leftBlink = getBlendshapeScore(categories, "eyeBlinkLeft");
                const rightBlink = getBlendshapeScore(
                  categories,
                  "eyeBlinkRight"
                );
                const avgBlink = (leftBlink + rightBlink) / 2;
                if (leftBlink > 0.45 && rightBlink > 0.45) {
                  blinkClosed = true;
                  peakScore = Math.max(peakScore, Math.min(0.99, avgBlink + 0.35));
                } else if (blinkClosed && leftBlink < 0.25 && rightBlink < 0.25) {
                  finishStep();
                }
              } else if (activeChallenge === "SMILE") {
                const smileLeft = getBlendshapeScore(
                  categories,
                  "mouthSmileLeft"
                );
                const smileRight = getBlendshapeScore(
                  categories,
                  "mouthSmileRight"
                );
                const avgSmile = (smileLeft + smileRight) / 2;
                if (avgSmile > 0.55) {
                  consecutiveFrames += 1;
                  peakScore = Math.max(peakScore, Math.min(0.99, avgSmile + 0.25));
                  if (consecutiveFrames >= 5) finishStep();
                } else {
                  consecutiveFrames = 0;
                }
              } else if (activeChallenge === "OPEN_MOUTH") {
                const jawOpen = getBlendshapeScore(categories, "jawOpen");
                if (jawOpen > 0.45) {
                  consecutiveFrames += 1;
                  peakScore = Math.max(peakScore, Math.min(0.99, jawOpen + 0.3));
                  if (consecutiveFrames >= 5) finishStep();
                } else {
                  consecutiveFrames = 0;
                }
              } else if (
                activeChallenge === "TURN_LEFT" ||
                activeChallenge === "TURN_RIGHT"
              ) {
                const nose = landmarks[1];
                const leftCheek = landmarks[234];
                const rightCheek = landmarks[454];
                if (nose && leftCheek && rightCheek) {
                  const leftEdge = Math.min(leftCheek.x, rightCheek.x);
                  const rightEdge = Math.max(leftCheek.x, rightCheek.x);
                  const ratio =
                    (nose.x - leftEdge) / Math.max(rightEdge - leftEdge, 0.001);

                  const passed =
                    activeChallenge === "TURN_RIGHT"
                      ? ratio < 0.36
                      : ratio > 0.64;

                  if (passed) {
                    consecutiveFrames += 1;
                    const yawConfidence =
                      activeChallenge === "TURN_RIGHT"
                        ? Math.min(0.99, 0.85 + (0.36 - ratio))
                        : Math.min(0.99, 0.85 + (ratio - 0.64));
                    peakScore = Math.max(peakScore, yawConfidence);
                    if (consecutiveFrames >= 5) finishStep();
                  } else {
                    consecutiveFrames = 0;
                  }
                }
              }
            }
          }

          if (!cancelled && !completed) {
            rafId = requestAnimationFrame(tick);
          }
        };

        rafId = requestAnimationFrame(tick);
      } catch (err) {
        cleanupMedia();
        if (cancelled) return;

        if (err instanceof DOMException) {
          if (
            err.name === "NotAllowedError" ||
            err.name === "PermissionDeniedError"
          ) {
            onErrorRef.current(
              "Izin kamera ditolak. Aktifkan akses kamera di browser lalu coba lagi."
            );
            return;
          }
          if (err.name === "NotFoundError") {
            onErrorRef.current(
              "Kamera tidak ditemukan pada perangkat Anda."
            );
            return;
          }
        }

        console.error("[FaceLivenessStep]", err);
        onErrorRef.current(
          "Gagal memulai verifikasi wajah. Pastikan kamera tersedia dan koneksi internet stabil."
        );
      }
    }

    void init();

    return () => {
      cancelled = true;
      cleanupMedia();
    };
  }, [challenges, sessionId]);

  const activeChallenge = challenges[currentStep] ?? challenges[0];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#465454]">
        <span>
          Langkah {Math.min(currentStep + 1, challenges.length)} dari{" "}
          {challenges.length}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 ${
            faceDetected
              ? "bg-[#EBF4EE] text-[#2D624C]"
              : "bg-[#FCF2DF] text-[#80521B]"
          }`}
        >
          {statusText}
        </span>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#EBEEEA] bg-[#172525]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full -scale-x-100 object-cover"
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 m-auto h-[72%] w-[48%] rounded-full border-2 transition-colors ${
            faceDetected ? "border-[#43A047]" : "border-white/70"
          }`}
        />
      </div>

      {activeChallenge && (
        <div className="rounded-lg bg-[#E8F2EF] p-3 text-center text-sm font-semibold text-[#0F5B5B]">
          {CHALLENGE_INSTRUCTIONS[activeChallenge]}
        </div>
      )}

      <button
        type="button"
        onClick={onCancel}
        className="w-full rounded-lg border border-[#D4DDDD] px-4 py-2 text-sm font-medium text-[#172525] hover:bg-[#F7F6F2]"
      >
        Batalkan & Kembali ke Form
      </button>
    </div>
  );
}
