import { useCallback, useEffect, useRef, useState } from "react";
import {
  breneoAiApi,
  formatAiErrorMessage,
  type AiChatMessage,
  type AiChatMode,
  type AiConversationSummary,
  type AiLanguage,
} from "@/api/ai/breneoAiApi";
import { useLanguage } from "@/contexts/LanguageContext";
import { trackEvent } from "@/lib/analytics";

export type VoiceCallState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking";

function recordingMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
    return "audio/webm;codecs=opus";
  }
  if (MediaRecorder.isTypeSupported("audio/webm")) return "audio/webm";
  if (MediaRecorder.isTypeSupported("audio/mp4")) return "audio/mp4";
  return "";
}

function detectMessageLanguage(text: string, fallback: AiLanguage): AiLanguage {
  if (/[\u10A0-\u10FF]/.test(text)) return "ka";
  if (/[A-Za-z]/.test(text)) return "en";
  return fallback;
}

export function useBreneoAiChat() {
  const { language } = useLanguage();
  const lang: AiLanguage = language === "ka" ? "ka" : "en";

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);

  // Per-message TTS state
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsPlayingId, setTtsPlayingId] = useState<string | null>(null);

  // Voice state (kept inside the same conversation)
  const [voiceState, setVoiceState] = useState<VoiceCallState>("idle");
  const [voiceLevel, setVoiceLevel] = useState<number>(0);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>("");
  const [voiceReply, setVoiceReply] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);
  const retryActionRef = useRef<(() => Promise<void>) | null>(null);

  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsObjectUrlRef = useRef<string | null>(null);

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopTts = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = "";
      ttsAudioRef.current = null;
    }
    if (ttsObjectUrlRef.current) {
      URL.revokeObjectURL(ttsObjectUrlRef.current);
      ttsObjectUrlRef.current = null;
    }
    setTtsLoadingId(null);
    setTtsPlayingId(null);
  }, []);

  const stopSpeech = useCallback(() => {
    stopTts();
    if (voiceAudioRef.current) {
      voiceAudioRef.current.onended = null;
      voiceAudioRef.current.onerror = null;
      voiceAudioRef.current.pause();
      voiceAudioRef.current.src = "";
      voiceAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [stopTts]);

  const stopAudioMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setVoiceLevel(0);
  }, []);

  const stopMedia = useCallback(() => {
    stopAudioMeter();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, [stopAudioMeter]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopMedia();
      stopSpeech();
    };
  }, [stopMedia, stopSpeech]);

  const clearError = useCallback(() => {
    setError(null);
    setCanRetry(false);
    retryActionRef.current = null;
  }, []);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const list = await breneoAiApi.listConversations();
      setConversations(list);
    } catch {
      // Keep existing list on transient error
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const ensureConversationId = useCallback(async (): Promise<string> => {
    if (conversationId) return conversationId;
    const conv = await breneoAiApi.createConversation(lang);
    setConversationId(conv.id);
    return conv.id;
  }, [conversationId, lang]);

  const startNewConversation = useCallback(() => {
    abortRef.current?.abort();
    stopMedia();
    stopSpeech();
    setConversationId(null);
    setMessages([]);
    clearError();
    setVoiceTranscript("");
    setVoiceReply("");
    setVoiceState("idle");
  }, [clearError, stopMedia, stopSpeech]);

  const selectConversation = useCallback(
    async (id: string) => {
      clearError();
      stopSpeech();
      setHistoryLoading(true);
      try {
        const conv = await breneoAiApi.getConversation(id);
        setConversationId(conv.id);
        setMessages(conv.messages ?? []);
      } catch (e) {
        const formatted = formatAiErrorMessage(e, lang);
        setError(formatted.message);
      } finally {
        setHistoryLoading(false);
      }
    },
    [clearError, lang, stopSpeech],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      try {
        await breneoAiApi.deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (conversationId === id) {
          startNewConversation();
        }
      } catch (e) {
        const formatted = formatAiErrorMessage(e, lang);
        setError(formatted.message);
      }
    },
    [conversationId, lang, startNewConversation],
  );

  const playBase64Audio = useCallback(
    async (base64: string, mimeType = "audio/mpeg") => {
      if (voiceMuted || !base64) {
        setVoiceState("idle");
        return;
      }
      stopSpeech();
      try {
        const audio = new Audio(`data:${mimeType};base64,${base64}`);
        voiceAudioRef.current = audio;
        audio.onended = () => {
          if (voiceAudioRef.current === audio) {
            voiceAudioRef.current = null;
          }
          setVoiceState("idle");
        };
        audio.onerror = () => {
          if (voiceAudioRef.current === audio) {
            voiceAudioRef.current = null;
          }
          setVoiceState("idle");
        };
        setVoiceState("speaking");
        await audio.play();
      } catch {
        setVoiceState("idle");
      }
    },
    [stopSpeech, voiceMuted],
  );

  const toggleMessageTts = useCallback(
    async (message: AiChatMessage) => {
      if (!message.content.trim()) return;
      if (ttsPlayingId === message.id || ttsLoadingId === message.id) {
        stopTts();
        return;
      }

      stopSpeech();
      clearError();
      setTtsLoadingId(message.id);

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      try {
        const msgLang = detectMessageLanguage(message.content, lang);
        const blob = await breneoAiApi.synthesizeSpeech({
          text: message.content,
          language: msgLang,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        ttsObjectUrlRef.current = url;

        const audio = new Audio(url);
        ttsAudioRef.current = audio;

        const cleanupAudio = () => {
          if (ttsAudioRef.current === audio) {
            ttsAudioRef.current = null;
          }
          if (ttsObjectUrlRef.current === url) {
            URL.revokeObjectURL(url);
            ttsObjectUrlRef.current = null;
          }
          setTtsPlayingId((prev) => (prev === message.id ? null : prev));
        };

        audio.onended = cleanupAudio;
        audio.onerror = cleanupAudio;

        setTtsLoadingId(null);
        setTtsPlayingId(message.id);
        await audio.play();
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        stopTts();
        const formatted = formatAiErrorMessage(e, lang);
        setError(formatted.message);
        setCanRetry(formatted.retryable);
        if (formatted.retryable) {
          retryActionRef.current = () => toggleMessageTts(message);
        }
      }
    },
    [clearError, lang, stopSpeech, stopTts, ttsLoadingId, ttsPlayingId],
  );

  const sendMessage = useCallback(
    async (rawText: string, mode: AiChatMode = "text") => {
      const text = rawText.trim();
      if (!text || sending) return;

      clearError();
      setSending(true);
      if (mode === "voice") {
        setVoiceTranscript(text);
        setVoiceState("thinking");
      }

      const userMsgId = `user-${Date.now()}`;
      const userMsg: AiChatMessage = {
        id: userMsgId,
        role: "user",
        content: text,
        mode,
        createdAt: new Date().toISOString(),
      };
      const assistantId = `assistant-${Date.now()}`;
      const placeholderMsg: AiChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        mode,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg, placeholderMsg]);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const activeId = await ensureConversationId();
        const result = await breneoAiApi.sendMessageStream({
          conversationId: activeId,
          content: text,
          inputMode: mode,
          stream: true,
          signal: controller.signal,
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + delta } : m,
              ),
            );
          },
        });

        setConversationId(result.conversationId);
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id === userMsgId && result.userMessageId) {
              return { ...m, id: result.userMessageId };
            }
            if (m.id === assistantId) {
              return result.message;
            }
            return m;
          }),
        );
        void refreshHistory();
        trackEvent("career_ai_message_sent", {
          input_mode: mode,
          message_length: text.length,
        });

        if (mode === "voice") {
          setVoiceReply(result.message.content);
          setVoiceState("idle");
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        const formatted = formatAiErrorMessage(e, lang);
        setError(formatted.message);
        setCanRetry(formatted.retryable);
        if (formatted.retryable) {
          setMessages((prev) =>
            prev.filter((m) => m.id !== assistantId && m.id !== userMsgId),
          );
          retryActionRef.current = () => sendMessage(text, mode);
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        }
        if (mode === "voice") {
          setVoiceState("idle");
        }
      } finally {
        setSending(false);
      }
    },
    [clearError, ensureConversationId, lang, refreshHistory, sending],
  );

  const submitVoiceBlob = useCallback(
    async (blob: Blob) => {
      if (blob.size < 200) {
        setVoiceState("idle");
        return;
      }

      clearError();
      setSending(true);
      setVoiceState("thinking");

      try {
        const activeId = await ensureConversationId();
        const res = await breneoAiApi.sendVoiceMessage({
          conversationId: activeId,
          audioBlob: blob,
          language: lang,
          synthesizeAudio: true,
        });

        setConversationId(res.conversationId);
        setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
        setVoiceTranscript(res.transcript || res.userMessage.content);
        setVoiceReply(res.assistantMessage.content);
        void refreshHistory();
        trackEvent("career_ai_message_sent", {
          input_mode: "voice_blob",
        });

        if (res.audioBase64) {
          await playBase64Audio(res.audioBase64, res.audioMimeType);
        } else {
          setVoiceState("idle");
        }
      } catch (e) {
        const formatted = formatAiErrorMessage(e, lang);
        setError(formatted.message);
        setCanRetry(formatted.retryable);
        if (formatted.retryable) {
          retryActionRef.current = () => submitVoiceBlob(blob);
        }
        setVoiceState("idle");
      } finally {
        setSending(false);
      }
    },
    [clearError, ensureConversationId, lang, playBase64Audio, refreshHistory],
  );

  const retryLastAction = useCallback(async () => {
    const action = retryActionRef.current;
    if (!action) return;
    retryActionRef.current = null;
    setCanRetry(false);
    setError(null);
    await action();
  }, []);

  const startVoiceRecording = useCallback(async () => {
    if (sending) return;
    clearError();
    stopSpeech();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        lang === "ka"
          ? "ხმის ჩაწერა ამ ბრაუზერში არ არის ხელმისაწვდომი."
          : "Voice recording is not supported in this browser.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live microphone volume meter for voice gradient sync
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) {
              sum += data[i];
            }
            const avg = sum / data.length / 255;
            const normalized = Math.min(1, Math.max(0, avg * 2.4));
            setVoiceLevel((prev) => prev * 0.55 + normalized * 0.45);
            meterRafRef.current = requestAnimationFrame(tick);
          };
          meterRafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Ignore Web Audio meter errors; recording still works
      }

      chunksRef.current = [];
      const mimeType = recordingMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopAudioMeter();
        const blob = new Blob(chunksRef.current, {
          type: mimeType || "audio/webm",
        });
        chunksRef.current = [];
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        await submitVoiceBlob(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setVoiceState("listening");
    } catch {
      setError(
        lang === "ka"
          ? "მიკროფონზე წვდომა უარყოფილია."
          : "Microphone access was denied.",
      );
      setVoiceState("idle");
    }
  }, [clearError, lang, sending, stopAudioMeter, stopSpeech, submitVoiceBlob]);

  const stopVoiceRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopMedia();
      setVoiceState("idle");
    }
  }, [stopMedia]);

  const endVoiceSession = useCallback(() => {
    stopMedia();
    stopSpeech();
    setVoiceState("idle");
  }, [stopMedia, stopSpeech]);

  return {
    lang,
    conversationId,
    messages,
    conversations,
    historyLoading,
    sending,
    error,
    canRetry,
    ttsLoadingId,
    ttsPlayingId,
    voiceState,
    voiceLevel,
    voiceMuted,
    voiceTranscript,
    voiceReply,
    setVoiceMuted,
    setError,
    refreshHistory,
    startNewConversation,
    selectConversation,
    deleteConversation,
    sendMessage,
    toggleMessageTts,
    retryLastAction,
    startVoiceRecording,
    stopVoiceRecording,
    endVoiceSession,
  };
}
