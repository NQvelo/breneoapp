import { useCallback, useEffect, useRef, useState } from "react";
import {
  breneoAiApi,
  formatAiErrorMessage,
  type AiChatMessage,
  type AiChatMode,
  type AiConversationSummary,
  type AiLanguage,
  type AiVoiceResponse,
} from "@/api/ai/breneoAiApi";
import { useLanguage } from "@/contexts/LanguageContext";
import { trackEvent } from "@/lib/analytics";
import {
  useBreneoVoiceChat,
  type VoiceChatState,
} from "@/hooks/useBreneoVoiceChat";

export type VoiceCallState = VoiceChatState;

function detectMessageLanguage(text: string, fallback: AiLanguage): AiLanguage {
  if (/[\u10A0-\u10FF]/.test(text)) return "ka";
  if (/[A-Za-z]/.test(text)) return "en";
  return fallback;
}

function appendMessagesUnique(
  existing: AiChatMessage[],
  incoming: AiChatMessage[],
): AiChatMessage[] {
  const seen = new Set(existing.map((m) => m.id));
  const additions = incoming.filter((m) => {
    if (!m.id || seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
  return additions.length > 0 ? [...existing, ...additions] : existing;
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

  const [voiceMuted, setVoiceMuted] = useState(false);

  const conversationIdRef = useRef<string | null>(null);
  conversationIdRef.current = conversationId;

  const abortRef = useRef<AbortController | null>(null);
  const retryActionRef = useRef<(() => Promise<void>) | null>(null);

  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsObjectUrlRef = useRef<string | null>(null);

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
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [stopTts]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeech();
    };
  }, [stopSpeech]);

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
    if (conversationIdRef.current) return conversationIdRef.current;
    const conv = await breneoAiApi.createConversation(lang);
    conversationIdRef.current = conv.id;
    setConversationId(conv.id);
    return conv.id;
  }, [lang]);

  const handleVoiceTurnComplete = useCallback(
    (res: AiVoiceResponse) => {
      conversationIdRef.current = res.conversationId;
      setConversationId(res.conversationId);
      setMessages((prev) =>
        appendMessagesUnique(prev, [res.userMessage, res.assistantMessage]),
      );
      void refreshHistory();
      trackEvent("career_ai_message_sent", {
        input_mode: "voice_blob",
      });
    },
    [refreshHistory],
  );

  const voice = useBreneoVoiceChat({
    language: lang,
    ensureConversationId,
    onTurnComplete: handleVoiceTurnComplete,
    onBeforeStart: () => {
      clearError();
      stopSpeech();
    },
  });

  const startNewConversation = useCallback(() => {
    abortRef.current?.abort();
    voice.stopVoiceSession();
    voice.resetVoiceDisplay();
    stopSpeech();
    conversationIdRef.current = null;
    setConversationId(null);
    setMessages([]);
    clearError();
  }, [clearError, stopSpeech, voice]);

  const selectConversation = useCallback(
    async (id: string) => {
      clearError();
      stopSpeech();
      setHistoryLoading(true);
      try {
        const conv = await breneoAiApi.getConversation(id);
        conversationIdRef.current = conv.id;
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
        conversationIdRef.current = result.conversationId;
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
      } finally {
        setSending(false);
      }
    },
    [clearError, ensureConversationId, lang, refreshHistory, sending],
  );

  const retryLastAction = useCallback(async () => {
    const action = retryActionRef.current;
    if (!action) return;
    retryActionRef.current = null;
    setCanRetry(false);
    setError(null);
    await action();
  }, []);

  const endVoiceSession = useCallback(() => {
    voice.stopVoiceSession();
    stopSpeech();
  }, [stopSpeech, voice]);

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
    voiceState: voice.voiceState,
    voiceLevel: voice.audioLevel,
    voiceSpeechDetected: voice.isSpeechDetected,
    voiceMuted,
    voiceTranscript: voice.transcript,
    voiceReply: voice.reply,
    voiceError: voice.error,
    voiceWarning: voice.warning,
    setVoiceMuted,
    setError,
    refreshHistory,
    startNewConversation,
    selectConversation,
    deleteConversation,
    sendMessage,
    toggleMessageTts,
    retryLastAction,
    startVoiceSession: voice.startVoiceSession,
    sendVoiceNow: voice.sendNow,
    skipVoiceSpeaking: voice.skipSpeaking,
    retryVoice: voice.retry,
    endVoiceSession,
  };
}
