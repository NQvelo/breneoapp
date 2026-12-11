import { useCallback, useEffect, useRef, useState } from "react";
import {
  breneoAiApi,
  type AiChatMessage,
  type AiChatMode,
  type AiConversationSummary,
} from "@/api/ai/breneoAiApi";
import { useLanguage } from "@/contexts/LanguageContext";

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

export function useBreneoAiChat() {
  const { language } = useLanguage();
  const lang: "en" | "ka" = language === "ka" ? "ka" : "en";

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice state (kept inside the same conversation)
  const [voiceState, setVoiceState] = useState<VoiceCallState>("idle");
  const [voiceLevel, setVoiceLevel] = useState<number>(0);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>("");
  const [voiceReply, setVoiceReply] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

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

  const startNewConversation = useCallback(() => {
    abortRef.current?.abort();
    stopMedia();
    stopSpeech();
    setConversationId(null);
    setMessages([]);
    setError(null);
    setVoiceTranscript("");
    setVoiceReply("");
    setVoiceState("idle");
  }, [stopMedia, stopSpeech]);

  const selectConversation = useCallback(async (id: string) => {
    setError(null);
    setHistoryLoading(true);
    try {
      const conv = await breneoAiApi.getConversation(id);
      setConversationId(conv.id);
      setMessages(conv.messages ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load conversation");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const deleteConversation = useCallback(
    async (id: string) => {
      try {
        await breneoAiApi.deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (conversationId === id) {
          startNewConversation();
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to delete conversation");
      }
    },
    [conversationId, startNewConversation],
  );

  const speakText = useCallback(
    (text: string) => {
      if (
        voiceMuted ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        !text.trim()
      ) {
        setVoiceState("idle");
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === "ka" ? "ka-GE" : "en-US";
      utterance.rate = 1.02;
      utterance.onstart = () => setVoiceState("speaking");
      utterance.onend = () => setVoiceState("idle");
      utterance.onerror = () => setVoiceState("idle");
      setVoiceState("speaking");
      window.speechSynthesis.speak(utterance);
    },
    [lang, voiceMuted],
  );

  const sendMessage = useCallback(
    async (rawText: string, mode: AiChatMode = "text") => {
      const text = rawText.trim();
      if (!text || sending) return;

      setError(null);
      setSending(true);
      if (mode === "voice") {
        setVoiceTranscript(text);
        setVoiceState("thinking");
      }

      const userMsg: AiChatMessage = {
        id: `user-${Date.now()}`,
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
        const result = await breneoAiApi.sendMessageStream({
          conversationId,
          message: text,
          language: lang,
          mode,
          signal: controller.signal,
          onConversationId: (id) => setConversationId(id),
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
          prev.map((m) => (m.id === assistantId ? result.message : m)),
        );
        void refreshHistory();

        if (mode === "voice") {
          setVoiceReply(result.message.content);
          speakText(result.message.content);
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        const msg =
          e instanceof Error ? e.message : "Could not reach Breneo AI.";
        setError(msg);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        if (mode === "voice") {
          setVoiceState("idle");
        }
      } finally {
        setSending(false);
      }
    },
    [conversationId, lang, refreshHistory, sending, speakText],
  );

  const startVoiceRecording = useCallback(async () => {
    if (sending) return;
    setError(null);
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
        if (blob.size < 200) {
          setVoiceState("idle");
          return;
        }
        setVoiceState("thinking");
        try {
          const transcript = await breneoAiApi.transcribeVoice(blob);
          if (!transcript) {
            setError(
              lang === "ka"
                ? "ხმა ვერ გაიშიფრა. სცადე თავიდან."
                : "Could not hear that clearly. Please try again.",
            );
            setVoiceState("idle");
            return;
          }
          await sendMessage(transcript, "voice");
        } catch (e) {
          setError(
            e instanceof Error ? e.message : "Voice transcription failed.",
          );
          setVoiceState("idle");
        }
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
  }, [lang, sendMessage, sending, stopSpeech]);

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
    startVoiceRecording,
    stopVoiceRecording,
    endVoiceSession,
  };
}
