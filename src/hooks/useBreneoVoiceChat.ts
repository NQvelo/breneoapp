import { useCallback, useEffect, useRef, useState } from "react";
import {
  breneoAiApi,
  formatAiErrorMessage,
  type AiLanguage,
  type AiVoiceResponse,
} from "@/api/ai/breneoAiApi";

export type VoiceChatState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "error";

export const VOICE_VAD_CONFIG = {
  /** RMS volume threshold (0..1) above which a frame counts as speech. */
  speechRmsThreshold: 0.025,
  /** Continuous/accumulated speech required before arming the silence timer. */
  minSpeechDurationMs: 250,
  /** Silence duration after speech before stopping and sending the turn. */
  silenceDurationMs: 1400,
  /** Minimum utterance duration required for auto-submitted turns. */
  minUtteranceMs: 400,
  /** Minimum blob byte size to avoid sending empty noise bursts. */
  minBlobBytes: 200,
  /** Maximum single-turn recording duration failsafe. */
  maxTurnDurationMs: 45000,
  /** Delay before auto-resuming listening when backend omits audio_base64. */
  missingAudioWarningDelayMs: 2200,
} as const;

// Tiny valid silent WAV used to unlock HTMLAudioElement autoplay on mobile/Safari
// inside the user's initial click gesture.
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export function selectSupportedRecordingMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ];
  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks
    }
  }
  return "";
}

export function getRecordingFilename(mimeType: string): string {
  return mimeType.toLowerCase().includes("mp4")
    ? "recording.mp4"
    : "recording.webm";
}

export function calculateRms(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const normalized = (samples[i] - 128) / 128;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / samples.length);
}

export function base64ToBlob(
  base64: string,
  mimeType = "audio/mpeg",
): Blob {
  const cleaned = base64.includes(",") ? base64.split(",").pop() ?? "" : base64;
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || "audio/mpeg" });
}

function formatMicError(err: unknown, lang: AiLanguage): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return lang === "ka"
      ? "მიკროფონზე წვდომა უარყოფილია. გთხოვ, ბრაუზერის პარამეტრებში ჩართო მიკროფონი."
      : "Microphone access was denied. Please allow microphone access in your browser settings.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return lang === "ka"
      ? "მიკროფონი ვერ მოიძებნა. შეამოწმე აუდიო მოწყობილობა."
      : "No microphone was found. Please check your audio device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return lang === "ka"
      ? "მიკროფონი სხვა აპლიკაციაშია დაკავებული."
      : "Microphone is currently in use by another application.";
  }
  return lang === "ka"
    ? "მიკროფონის ჩართვა ვერ მოხერხდა."
    : "Could not access the microphone.";
}

interface ActiveTurn {
  id: number;
  startedAt: number;
  speechAccumulatedMs: number;
  speechStarted: boolean;
  speechStartedAt: number;
  silenceStartedAt: number | null;
  lastFrameAt: number;
  manualSubmitRequested: boolean;
  maxDurationReached: boolean;
  cancelled: boolean;
}

export interface UseBreneoVoiceChatOptions {
  language: AiLanguage;
  ensureConversationId: () => Promise<string>;
  onTurnComplete?: (response: AiVoiceResponse) => void;
  onBeforeStart?: () => void;
}

export function useBreneoVoiceChat({
  language,
  ensureConversationId,
  onTurnComplete,
  onBeforeStart,
}: UseBreneoVoiceChatOptions) {
  const [voiceState, setVoiceState] = useState<VoiceChatState>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [isSpeechDetected, setIsSpeechDetected] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const langRef = useRef<AiLanguage>(language);
  langRef.current = language;
  const ensureConversationIdRef = useRef(ensureConversationId);
  ensureConversationIdRef.current = ensureConversationId;
  const onTurnCompleteRef = useRef(onTurnComplete);
  onTurnCompleteRef.current = onTurnComplete;
  const onBeforeStartRef = useRef(onBeforeStart);
  onBeforeStartRef.current = onBeforeStart;

  const sessionActiveRef = useRef(false);
  const inFlightRef = useRef(false);
  const turnIdRef = useRef(0);
  const activeTurnRef = useRef<ActiveTurn | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const resumeTimerRef = useRef<number | null>(null);

  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const playbackUrlRef = useRef<string | null>(null);
  const lastFailedBlobRef = useRef<Blob | null>(null);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const revokePlaybackUrl = useCallback(() => {
    if (playbackUrlRef.current) {
      URL.revokeObjectURL(playbackUrlRef.current);
      playbackUrlRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    const audio = playbackAudioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch {
        // ignore
      }
    }
    revokePlaybackUrl();
  }, [revokePlaybackUrl]);

  const stopVadAndMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
    setIsSpeechDetected(false);
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const cancelActiveRecording = useCallback(() => {
    if (activeTurnRef.current) {
      activeTurnRef.current.cancelled = true;
      activeTurnRef.current = null;
    }
    stopVadAndMeter();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      } catch {
        // ignore
      }
    }
    chunksRef.current = [];
    stopStream();
  }, [stopStream, stopVadAndMeter]);

  const unlockAudio = useCallback(() => {
    if (typeof Audio === "undefined") return;
    if (!playbackAudioRef.current) {
      playbackAudioRef.current = new Audio();
      playbackAudioRef.current.setAttribute("playsinline", "true");
    }
    const audio = playbackAudioRef.current;
    audio.src = SILENT_WAV_DATA_URI;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      void playPromise
        .then(() => {
          // Only pause/reset if we haven't already started playing a real response
          if (audio.src === SILENT_WAV_DATA_URI) {
            audio.pause();
            audio.currentTime = 0;
          }
        })
        .catch(() => {
          // Autoplay unlock may still fail on restricted environments; real playback will report a warning if blocked
        });
    }
  }, []);

  // Forward ref so callbacks can invoke beginListeningTurn without circular deps
  const beginListeningTurnRef = useRef<() => Promise<void>>(async () => {});

  const scheduleResumeListening = useCallback(
    (delayMs: number) => {
      clearResumeTimer();
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (sessionActiveRef.current && !inFlightRef.current) {
          setWarning(null);
          void beginListeningTurnRef.current();
        }
      }, delayMs);
    },
    [clearResumeTimer],
  );

  const playResponseAudio = useCallback(
    async (base64: string, mimeType?: string) => {
      if (!sessionActiveRef.current) return;
      stopPlayback();

      let blob: Blob;
      try {
        blob = base64ToBlob(base64, mimeType || "audio/mpeg");
      } catch {
        setWarning(
          langRef.current === "ka"
            ? "ხმოვანი პასუხის გახსნა ვერ მოხერხდა — ტექსტი ჩატშია."
            : "Could not decode voice audio — text reply is shown in chat.",
        );
        scheduleResumeListening(VOICE_VAD_CONFIG.missingAudioWarningDelayMs);
        return;
      }

      const url = URL.createObjectURL(blob);
      playbackUrlRef.current = url;

      if (!playbackAudioRef.current) {
        playbackAudioRef.current = new Audio();
        playbackAudioRef.current.setAttribute("playsinline", "true");
      }
      const audio = playbackAudioRef.current;

      const handleFinish = () => {
        if (playbackUrlRef.current === url) {
          stopPlayback();
        }
        if (sessionActiveRef.current && !inFlightRef.current) {
          void beginListeningTurnRef.current();
        }
      };

      const handleError = () => {
        if (playbackUrlRef.current === url) {
          stopPlayback();
        }
        if (!sessionActiveRef.current) return;
        setWarning(
          langRef.current === "ka"
            ? "აუდიოს დაკვრა ვერ მოხერხდა — ტექსტი ჩატშია."
            : "Could not play audio — text reply is shown in chat.",
        );
        scheduleResumeListening(VOICE_VAD_CONFIG.missingAudioWarningDelayMs);
      };

      audio.src = url;
      audio.onended = handleFinish;
      audio.onerror = handleError;
      setVoiceState("speaking");

      try {
        await audio.play();
      } catch {
        handleError();
      }
    },
    [scheduleResumeListening, stopPlayback],
  );

  const submitVoiceBlob = useCallback(
    async (blob: Blob) => {
      if (!sessionActiveRef.current || inFlightRef.current) return;
      if (blob.size < VOICE_VAD_CONFIG.minBlobBytes) {
        void beginListeningTurnRef.current();
        return;
      }

      inFlightRef.current = true;
      lastFailedBlobRef.current = blob;
      setError(null);
      setWarning(null);
      setVoiceState("processing");

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const activeId = await ensureConversationIdRef.current();
        if (controller.signal.aborted || !sessionActiveRef.current) return;

        const res = await breneoAiApi.sendVoiceMessage({
          conversationId: activeId,
          audioBlob: blob,
          language: langRef.current,
          synthesizeAudio: true,
          signal: controller.signal,
        });

        if (controller.signal.aborted || !sessionActiveRef.current) return;

        lastFailedBlobRef.current = null;
        setTranscript(res.transcript || res.userMessage.content);
        setReply(res.assistantMessage.content);
        onTurnCompleteRef.current?.(res);

        // Release in-flight lock before starting playback so skip/stop transitions cleanly
        inFlightRef.current = false;
        abortRef.current = null;

        if (res.audioBase64 && res.audioBase64.trim()) {
          await playResponseAudio(res.audioBase64, res.audioMimeType);
        } else {
          setWarning(
            langRef.current === "ka"
              ? "ხმოვანი პასუხი დროებით მიუწვდომელია — ტექსტური პასუხი ჩატშია."
              : "Voice audio is unavailable — text reply added to chat.",
          );
          scheduleResumeListening(VOICE_VAD_CONFIG.missingAudioWarningDelayMs);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError" || !sessionActiveRef.current) {
          return;
        }
        const formatted = formatAiErrorMessage(err, langRef.current);
        setError(formatted.message);
        setVoiceState("error");
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        inFlightRef.current = false;
      }
    },
    [playResponseAudio, scheduleResumeListening],
  );

  const beginListeningTurn = useCallback(async () => {
    if (!sessionActiveRef.current || inFlightRef.current) return;

    clearResumeTimer();
    cancelActiveRecording();
    stopPlayback();
    setError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        langRef.current === "ka"
          ? "ხმის ჩაწერა ამ ბრაუზერში არ არის ხელმისაწვდომი."
          : "Voice recording is not supported in this browser.",
      );
      setVoiceState("error");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (!sessionActiveRef.current) return;
      setError(formatMicError(err, langRef.current));
      setVoiceState("error");
      return;
    }

    if (!sessionActiveRef.current || inFlightRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;

    const turnId = turnIdRef.current + 1;
    turnIdRef.current = turnId;
    const now = performance.now();
    const turn: ActiveTurn = {
      id: turnId,
      startedAt: now,
      speechAccumulatedMs: 0,
      speechStarted: false,
      speechStartedAt: 0,
      silenceStartedAt: null,
      lastFrameAt: now,
      manualSubmitRequested: false,
      maxDurationReached: false,
      cancelled: false,
    };
    activeTurnRef.current = turn;

    const mimeType = selectSupportedRecordingMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];

    const triggerStop = () => {
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
    };

    recorder.ondataavailable = (event) => {
      if (turn.cancelled) return;
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      stopVadAndMeter();
      stopStream();
      if (mediaRecorderRef.current === recorder) {
        mediaRecorderRef.current = null;
      }
      if (activeTurnRef.current?.id === turnId) {
        activeTurnRef.current = null;
      }

      const chunks = chunksRef.current;
      chunksRef.current = [];

      if (turn.cancelled || !sessionActiveRef.current || turnId !== turnIdRef.current) {
        return;
      }

      const blobType = mimeType || chunks[0]?.type || "audio/webm";
      const blob = new Blob(chunks, { type: blobType });
      const utteranceDurationMs = turn.speechStarted
        ? performance.now() - turn.speechStartedAt
        : 0;

      const isManualOrMax = turn.manualSubmitRequested || turn.maxDurationReached;
      const meetsAutoThreshold =
        turn.speechStarted &&
        utteranceDurationMs >= VOICE_VAD_CONFIG.minUtteranceMs &&
        blob.size >= VOICE_VAD_CONFIG.minBlobBytes;
      const meetsManualThreshold = blob.size >= VOICE_VAD_CONFIG.minBlobBytes;

      if (isManualOrMax ? meetsManualThreshold : meetsAutoThreshold) {
        void submitVoiceBlob(blob);
      } else {
        // Ignore silence or tiny noise bursts and keep listening
        void beginListeningTurnRef.current();
      }
    };

    // Start Web Audio API VAD + RMS level meter
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.2;
        source.connect(analyser);

        const timeDomain = new Uint8Array(analyser.fftSize);

        const tick = () => {
          if (
            turn.cancelled ||
            !sessionActiveRef.current ||
            turnId !== turnIdRef.current ||
            recorder.state === "inactive"
          ) {
            return;
          }

          analyser.getByteTimeDomainData(timeDomain);
          const rms = calculateRms(timeDomain);
          const visualLevel = Math.min(1, Math.max(0, rms * 6));
          setAudioLevel((prev) => prev * 0.55 + visualLevel * 0.45);

          const current = performance.now();
          const dt = Math.min(200, Math.max(0, current - turn.lastFrameAt));
          turn.lastFrameAt = current;

          // Max turn duration failsafe so a noisy room never records forever
          if (current - turn.startedAt >= VOICE_VAD_CONFIG.maxTurnDurationMs) {
            turn.maxDurationReached = true;
            triggerStop();
            return;
          }

          if (rms >= VOICE_VAD_CONFIG.speechRmsThreshold) {
            turn.silenceStartedAt = null;
            if (!turn.speechStarted) {
              turn.speechAccumulatedMs += dt;
              if (turn.speechAccumulatedMs >= VOICE_VAD_CONFIG.minSpeechDurationMs) {
                turn.speechStarted = true;
                turn.speechStartedAt = current - turn.speechAccumulatedMs;
                setIsSpeechDetected(true);
              }
            }
          } else if (!turn.speechStarted) {
            turn.speechAccumulatedMs = Math.max(
              0,
              turn.speechAccumulatedMs - dt * 0.5,
            );
          } else {
            if (turn.silenceStartedAt === null) {
              turn.silenceStartedAt = current;
            } else if (
              current - turn.silenceStartedAt >=
              VOICE_VAD_CONFIG.silenceDurationMs
            ) {
              triggerStop();
              return;
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      }
    } catch {
      // If Web Audio API fails, manual "Send now" still works
    }

    try {
      recorder.start(100);
    } catch {
      recorder.start();
    }
    setVoiceState("listening");
  }, [
    cancelActiveRecording,
    clearResumeTimer,
    stopPlayback,
    stopStream,
    stopVadAndMeter,
    submitVoiceBlob,
  ]);

  beginListeningTurnRef.current = beginListeningTurn;

  const startVoiceSession = useCallback(async () => {
    onBeforeStartRef.current?.();
    // Unlock HTMLAudioElement playback synchronously inside the user click gesture
    unlockAudio();
    sessionActiveRef.current = true;
    lastFailedBlobRef.current = null;
    setError(null);
    setWarning(null);
    await beginListeningTurn();
  }, [beginListeningTurn, unlockAudio]);

  const stopVoiceSession = useCallback(() => {
    sessionActiveRef.current = false;
    turnIdRef.current += 1;
    clearResumeTimer();
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    lastFailedBlobRef.current = null;
    cancelActiveRecording();
    stopPlayback();
    setError(null);
    setWarning(null);
    setVoiceState("idle");
  }, [cancelActiveRecording, clearResumeTimer, stopPlayback]);

  const sendNow = useCallback(() => {
    const turn = activeTurnRef.current;
    const recorder = mediaRecorderRef.current;
    if (!turn || !recorder || recorder.state === "inactive") return;
    turn.manualSubmitRequested = true;
    try {
      recorder.stop();
    } catch {
      // ignore
    }
  }, []);

  const skipSpeaking = useCallback(() => {
    if (!sessionActiveRef.current) return;
    clearResumeTimer();
    stopPlayback();
    setWarning(null);
    void beginListeningTurn();
  }, [beginListeningTurn, clearResumeTimer, stopPlayback]);

  const retry = useCallback(async () => {
    if (!sessionActiveRef.current) {
      sessionActiveRef.current = true;
    }
    unlockAudio();
    setError(null);
    setWarning(null);
    const failedBlob = lastFailedBlobRef.current;
    if (failedBlob) {
      await submitVoiceBlob(failedBlob);
    } else {
      await beginListeningTurn();
    }
  }, [beginListeningTurn, submitVoiceBlob, unlockAudio]);

  const resetVoiceDisplay = useCallback(() => {
    setTranscript("");
    setReply("");
    setError(null);
    setWarning(null);
    lastFailedBlobRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      turnIdRef.current += 1;
      clearResumeTimer();
      abortRef.current?.abort();
      cancelActiveRecording();
      stopPlayback();
      playbackAudioRef.current = null;
    };
  }, [cancelActiveRecording, clearResumeTimer, stopPlayback]);

  return {
    voiceState,
    audioLevel,
    isSpeechDetected,
    transcript,
    reply,
    error,
    warning,
    startVoiceSession,
    stopVoiceSession,
    sendNow,
    skipSpeaking,
    retry,
    resetVoiceDisplay,
  };
}
