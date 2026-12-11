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
  const { isOpen, openAi, closeAi } = useBreneoAi();
  const [view, setView] = useState<AiPanelView>("chat");

  const {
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
    refreshHistory,
    startNewConversation,
    selectConversation,
    deleteConversation,
    sendMessage,
    startVoiceRecording,
    stopVoiceRecording,
    endVoiceSession,
  } = useBreneoAiChat();

  useEffect(() => {
    if (isOpen) {
      void refreshHistory();
    }
  }, [isOpen, refreshHistory]);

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
      voiceState={voiceState}
      voiceMuted={voiceMuted}
      voiceTranscript={voiceTranscript}
      voiceReply={voiceReply}
      isMobile={isMobile}
      onToggleMute={() => setVoiceMuted((prev) => !prev)}
      onSendMessage={(text) => void sendMessage(text, "text")}
      onNewChat={startNewConversation}
      onSelectConversation={(id) => void selectConversation(id)}
      onDeleteConversation={(id) => void deleteConversation(id)}
      onStartVoiceRecording={() => void startVoiceRecording()}
      onStopVoiceRecording={stopVoiceRecording}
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
          onOpenChange={(open) => {
            if (!open) handleClose();
            else openAi();
          }}
        >
          <DrawerContent className="flex h-[92dvh] max-h-[92dvh] flex-col overflow-hidden !rounded-t-[36px] !rounded-b-none border-t border-l border-r border-border !bg-white dark:!bg-[#242424]">
            {panelContent}
          </DrawerContent>
        </Drawer>
      ) : null}
    </>
  );
};
