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
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>("");
  const [voiceReply, setVoiceReply] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopMedia = useCallback(() => {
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
  }, []);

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
