import { describe, expect, it, afterEach } from "vitest";
import {
  VOICE_VAD_CONFIG,
  base64ToBlob,
  calculateRms,
  getRecordingFilename,
  selectSupportedRecordingMimeType,
} from "@/hooks/useBreneoVoiceChat";
import { AiApiError, formatAiErrorMessage } from "@/api/ai/breneoAiApi";

describe("useBreneoVoiceChat helpers", () => {
  const originalMediaRecorder = globalThis.MediaRecorder;

  afterEach(() => {
    if (originalMediaRecorder) {
      globalThis.MediaRecorder = originalMediaRecorder;
    } else {
      // @ts-expect-error cleanup test stub
      delete globalThis.MediaRecorder;
    }
  });

  it("picks recording mime types in preferred order", () => {
    globalThis.MediaRecorder = {
      isTypeSupported: (mime: string) => mime === "audio/webm" || mime === "audio/mp4",
    } as unknown as typeof MediaRecorder;
    expect(selectSupportedRecordingMimeType()).toBe("audio/webm");

    globalThis.MediaRecorder = {
      isTypeSupported: (mime: string) => mime === "audio/mp4",
    } as unknown as typeof MediaRecorder;
    expect(selectSupportedRecordingMimeType()).toBe("audio/mp4");

    globalThis.MediaRecorder = {
      isTypeSupported: () => true,
    } as unknown as typeof MediaRecorder;
    expect(selectSupportedRecordingMimeType()).toBe("audio/webm;codecs=opus");
  });

  it("maps mime type to matching upload filename", () => {
    expect(getRecordingFilename("audio/webm;codecs=opus")).toBe("recording.webm");
    expect(getRecordingFilename("audio/webm")).toBe("recording.webm");
    expect(getRecordingFilename("audio/mp4")).toBe("recording.mp4");
  });

  it("calculates RMS volume from time-domain samples", () => {
    // Silence is centered at 128
    expect(calculateRms(new Uint8Array([128, 128, 128, 128]))).toBeCloseTo(0, 5);
    // Max amplitude square wave -> RMS ~ 1
    expect(calculateRms(new Uint8Array([0, 255, 0, 255]))).toBeGreaterThan(0.99);
    expect(calculateRms(new Uint8Array([]))).toBe(0);
  });

  it("decodes base64 audio into a typed Blob", async () => {
    const raw = "hello-audio";
    const blob = base64ToBlob(btoa(raw), "audio/mpeg");
    expect(blob.type).toBe("audio/mpeg");
    expect(blob.size).toBe(raw.length);
  });

  it("uses expected VAD timing defaults", () => {
    expect(VOICE_VAD_CONFIG.minSpeechDurationMs).toBeGreaterThanOrEqual(200);
    expect(VOICE_VAD_CONFIG.minSpeechDurationMs).toBeLessThanOrEqual(300);
    expect(VOICE_VAD_CONFIG.silenceDurationMs).toBeGreaterThanOrEqual(1300);
    expect(VOICE_VAD_CONFIG.silenceDurationMs).toBeLessThanOrEqual(1500);
    expect(VOICE_VAD_CONFIG.minUtteranceMs).toBeGreaterThanOrEqual(400);
    expect(VOICE_VAD_CONFIG.maxTurnDurationMs).toBe(45000);
  });

  it("surfaces backend error.message for 429, 503, and 504", () => {
    const err429 = new AiApiError("Rate limit exceeded: retry in 30s", {
      status: 429,
      code: "rate_limit_exceeded",
    });
    expect(formatAiErrorMessage(err429, "ka").message).toBe(
      "Rate limit exceeded: retry in 30s",
    );

    const err503 = new AiApiError("ElevenLabs STT is not configured", {
      status: 503,
      code: "ai_not_configured",
    });
    expect(formatAiErrorMessage(err503, "ka").message).toBe(
      "ElevenLabs STT is not configured",
    );

    const err504 = new AiApiError("Voice synthesis timed out", {
      status: 504,
      code: "ai_timeout",
      retryable: true,
    });
    expect(formatAiErrorMessage(err504, "ka").message).toBe(
      "Voice synthesis timed out",
    );
    expect(formatAiErrorMessage(err504, "ka").retryable).toBe(true);
  });
});
