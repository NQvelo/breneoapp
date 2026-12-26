import React, { useEffect, useState } from "react";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { useMobile } from "@/hooks/use-mobile";
import { useBreneoAiChat } from "@/hooks/useBreneoAiChat";
import { cn } from "@/lib/utils";
import { useBreneoAi } from "./BreneoAiContext";
import {
  BreneoAiPanelContent,
  type AiPanelView,
} from "./BreneoAiPanelContent";

export const BreneoAiWidget: React.FC = () => {
  const isMobile = useMobile();
  const {
    isOpen,
    pendingPrompt,
    pendingView,
    openAi,
    clearPendingPrompt,
    clearPendingView,
    closeAi,
  } = useBreneoAi();
  const [view, setView] = useState<AiPanelView>("chat");
  const [mobileViewportHeight, setMobileViewportHeight] = useState<
    number | null
  >(null);

  useEffect(() => {
    if (!isMobile || !isOpen || typeof window === "undefined") {
      setMobileViewportHeight(null);
      return;
    }

    const vv = window.visualViewport;
    if (!vv) return;

    const syncViewport = () => {
      setMobileViewportHeight(Math.round(vv.height));
    };

    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
    };
  }, [isMobile, isOpen]);

  const {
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
    voiceSpeechDetected,
    voiceMuted,
    voiceTranscript,
    voiceReply,
    voiceError,
    voiceWarning,
    setVoiceMuted,
    refreshHistory,
    startNewConversation,
    selectConversation,
    deleteConversation,
    sendMessage,
    toggleMessageTts,
    retryLastAction,
    startVoiceSession,
    sendVoiceNow,
    skipVoiceSpeaking,
    retryVoice,
    endVoiceSession,
  } = useBreneoAiChat();

  useEffect(() => {
    if (isOpen) {
      void refreshHistory();
    }
  }, [isOpen, refreshHistory]);

  useEffect(() => {
    if (!isOpen || !pendingView) return;
    const nextView = pendingView;
    clearPendingView();
    if (view === "voice" && nextView !== "voice") {
      endVoiceSession();
    }
    setView(nextView);
    if (nextView === "voice") {
      void startVoiceSession();
    }
  }, [clearPendingView, endVoiceSession, isOpen, pendingView, startVoiceSession, view]);

  useEffect(() => {
    if (!isOpen || !pendingPrompt) return;
    const prompt = pendingPrompt;
    clearPendingPrompt();
    if (view === "voice") {
      endVoiceSession();
    }
    setView("chat");
    void sendMessage(prompt, "text");
  }, [clearPendingPrompt, endVoiceSession, isOpen, pendingPrompt, sendMessage, view]);

  const handleClose = () => {
    endVoiceSession();
    closeAi();
  };

  const handleMinimize = () => {
    closeAi();
  };

  const panelContent = (
    <BreneoAiPanelContent
      lang={lang}
      view={view}
      onViewChange={(nextView) => {
        if (view === "voice" && nextView !== "voice") {
          endVoiceSession();
        }
        setView(nextView);
      }}
      messages={messages}
      conversations={conversations}
      activeConversationId={conversationId}
      historyLoading={historyLoading}
      sending={sending}
      error={error}
      canRetry={canRetry}
      ttsLoadingId={ttsLoadingId}
      ttsPlayingId={ttsPlayingId}
      voiceState={voiceState}
      voiceLevel={voiceLevel}
      voiceSpeechDetected={voiceSpeechDetected}
      voiceMuted={voiceMuted}
      voiceTranscript={voiceTranscript}
      voiceReply={voiceReply}
      voiceError={voiceError}
      voiceWarning={voiceWarning}
      isMobile={isMobile}
      onToggleMute={() => setVoiceMuted((prev) => !prev)}
      onSendMessage={(text) => void sendMessage(text, "text")}
      onToggleTts={(msg) => void toggleMessageTts(msg)}
      onRetry={() => void retryLastAction()}
      onNewChat={startNewConversation}
      onSelectConversation={(id) => void selectConversation(id)}
      onDeleteConversation={(id) => void deleteConversation(id)}
      onStartVoiceSession={() => void startVoiceSession()}
      onSendVoiceNow={sendVoiceNow}
      onSkipVoiceSpeaking={skipVoiceSpeaking}
      onRetryVoice={() => void retryVoice()}
      onEndVoiceCall={endVoiceSession}
      onMinimize={handleMinimize}
      onClose={handleClose}
    />
  );

  return (
    <>
      {/* Desktop: Floating bottom-right AI chat panel */}
      {!isMobile && isOpen ? (
        <aside
          aria-label="Breneo AI"
          className={cn(
            "fixed bottom-6 right-6 z-50 flex flex-col overflow-hidden rounded-3xl border border-border bg-white dark:bg-[#242424]",
            "w-[400px] lg:w-[420px] max-w-[calc(100vw-3rem)] h-[min(620px,calc(100vh-3rem))]",
            "shadow-[0_20px_60px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.5)]",
            "animate-in fade-in-0 slide-in-from-bottom-4 duration-200",
          )}
        >
          {panelContent}
        </aside>
      ) : null}

      {/* Mobile: Existing Breneo design system Drawer modal */}
      {isMobile ? (
        <Drawer
          open={isOpen}
          repositionInputs={false}
          onOpenChange={(open) => {
            if (!open) handleClose();
            else openAi();
          }}
        >
          <DrawerContent
            style={
              mobileViewportHeight
                ? {
                    height: `${Math.min(
                      Math.round(mobileViewportHeight * 0.92),
                      mobileViewportHeight - 12,
                    )}px`,
                    maxHeight: `${mobileViewportHeight - 12}px`,
                  }
                : undefined
            }
            className="!mt-0 flex h-[90dvh] max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] flex-col overflow-hidden !rounded-t-[36px] !rounded-b-none border-t border-l border-r border-border !bg-white dark:!bg-[#242424]"
          >
            {panelContent}
          </DrawerContent>
        </Drawer>
      ) : null}
    </>
  );
};
