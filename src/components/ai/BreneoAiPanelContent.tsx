import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Clock,
  Loader2,
  Mic,
  Minus,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  X,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type {
  AiChatMessage,
  AiConversationSummary,
} from "@/api/ai/breneoAiApi";
import type { VoiceCallState } from "@/hooks/useBreneoAiChat";
import {
  BRENEO_AI_ROTATE_ANIMATION_SRC,
  BreneoAiIllustration,
} from "./BreneoAiIllustration";
import { BreneoAiMarkdown } from "./BreneoAiMarkdown";

export type AiPanelView = "chat" | "voice" | "history";

interface BreneoAiPanelContentProps {
  lang: "en" | "ka";
  view: AiPanelView;
  onViewChange: (view: AiPanelView) => void;
  messages: AiChatMessage[];
  conversations: AiConversationSummary[];
  activeConversationId: string | null;
  historyLoading: boolean;
  sending: boolean;
  error: string | null;
  canRetry?: boolean;
  ttsLoadingId?: string | null;
  ttsPlayingId?: string | null;
  voiceState: VoiceCallState;
  voiceLevel: number;
  voiceMuted: boolean;
  voiceTranscript: string;
  voiceReply: string;
  isMobile?: boolean;
  onToggleMute: () => void;
  onSendMessage: (text: string) => void;
  onToggleTts?: (message: AiChatMessage) => void;
  onRetry?: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onStartVoiceRecording: () => void;
  onStopVoiceRecording: () => void;
  onEndVoiceCall: () => void;
  onMinimize?: () => void;
  onClose: () => void;
}

const SUGGESTED_PROMPTS = {
  en: [
    "Review my career options",
    "Help me improve my CV",
    "Prepare me for an interview",
    "Suggest skills to learn next",
  ],
  ka: [
    "დამეხმარე კარიერის არჩევაში",
    "როგორ გავაუმჯობესო CV?",
    "მომამზადე გასაუბრებისთვის",
    "რა უნარები ვისწავლო შემდეგ?",
  ],
};

function TypingDots() {
  return (
    <span className="flex h-5 items-center gap-1 px-0.5" aria-hidden="true">
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400"
          style={{
            animationDelay: `${dot * 0.15}s`,
            animationDuration: "0.9s",
          }}
        />
      ))}
    </span>
  );
}

export const BreneoAiPanelContent: React.FC<BreneoAiPanelContentProps> = ({
  lang,
  view,
  onViewChange,
  messages,
  conversations,
  activeConversationId,
  historyLoading,
  sending,
  error,
  canRetry = false,
  ttsLoadingId = null,
  ttsPlayingId = null,
  voiceState,
  voiceLevel,
  voiceMuted,
  voiceTranscript,
  voiceReply,
  isMobile = false,
  onToggleMute,
  onSendMessage,
  onToggleTts,
  onRetry,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onStartVoiceRecording,
  onStopVoiceRecording,
  onEndVoiceCall,
  onMinimize,
  onClose,
}) => {
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (view === "chat") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, view]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    onSendMessage(text);
  };

  const prompts = SUGGESTED_PROMPTS[lang];
  const greetingTitle =
    lang === "ka" ? "გამარჯობა, მე ვარ Breneo AI" : "Hi, I'm Breneo AI";
  const greetingSubtitle =
    lang === "ka"
      ? "დამისვი კითხვა კარიერის, CV-ის, ვაკანსიების ან გასაუბრების შესახებ."
      : "Ask me about your career path, CV, job matches, or interview prep.";

  const voiceStatusText =
    voiceState === "listening"
      ? lang === "ka"
        ? "გისმენ… დააჭირე გასაგზავნად"
        : "Listening… tap mic to send"
      : voiceState === "thinking"
        ? lang === "ka"
          ? "ვფიქრობ…"
          : "Thinking…"
        : voiceState === "speaking"
          ? lang === "ka"
            ? "გპასუხობ…"
            : "Speaking…"
          : lang === "ka"
            ? "დააჭირე მიკროფონს სასაუბროდ"
            : "Tap the microphone to start speaking";

  return (
    <div className="flex h-full min-h-0 flex-col bg-white text-foreground dark:bg-[#242424]">
      {/* Shared AI Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {view !== "chat" ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onViewChange("chat")}
              aria-label={lang === "ka" ? "უკან" : "Back to chat"}
              className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          ) : (
            <BreneoAiIllustration
              animated={false}
              className="h-8 w-8 rounded-full border border-border/60"
            />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold leading-tight text-foreground">
              {view === "history"
                ? lang === "ka"
                  ? "ისტორია"
                  : "Conversation history"
                : view === "voice"
                  ? lang === "ka"
                    ? "ხმოვანი ჩატი"
                    : "Breneo AI Voice"
                  : "Breneo AI"}
            </h2>
            <p className="truncate text-[11px] text-muted-foreground">
              {lang === "ka" ? "კარიერული ასისტენტი" : "Career & learning assistant"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() =>
              onViewChange(view === "history" ? "chat" : "history")
            }
            aria-label={
              lang === "ka" ? "საუბრების ისტორია" : "Conversation history"
            }
            title={lang === "ka" ? "ისტორია" : "History"}
            className={cn(
              "h-8 w-8 rounded-full text-muted-foreground hover:text-foreground",
              view === "history" && "bg-muted text-foreground",
            )}
          >
            <Clock className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              onNewChat();
              onViewChange("chat");
            }}
            aria-label={lang === "ka" ? "ახალი ჩატი" : "New conversation"}
            title={lang === "ka" ? "ახალი ჩატი" : "New chat"}
            className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
          >
            <Plus className="h-4 w-4" />
          </Button>
          {onMinimize && !isMobile ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onMinimize}
              aria-label={lang === "ka" ? "ჩაკეცვა" : "Minimize"}
              title={lang === "ka" ? "ჩაკეცვა" : "Minimize"}
              className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
            >
              <Minus className="h-4 w-4" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={lang === "ka" ? "დახურვა" : "Close"}
            title={lang === "ka" ? "დახურვა" : "Close"}
            className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {/* Body */}
      {view === "history" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {historyLoading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <BreneoAiIllustration className="mb-3 h-16 w-16" />
              <p className="text-sm font-medium text-foreground">
                {lang === "ka"
                  ? "ჯერ საუბრები არ გაქვს"
                  : "No conversations yet"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {lang === "ka"
                  ? "დაიწყე ახალი დიალოგი Breneo AI-სთან."
                  : "Start a chat with Breneo AI to see it here."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                return (
                  <div
                    key={conv.id}
                    className={cn(
                      "group flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 transition-colors",
                      isActive
                        ? "border-breneo-blue/40 bg-breneo-blue/5"
                        : "border-border/70 hover:bg-muted/50",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onViewChange("chat");
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-medium text-foreground">
                        {conv.title || "Conversation"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {conv.messageCount}{" "}
                        {lang === "ka" ? "შეტყობინება" : "messages"}
                      </p>
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={lang === "ka" ? "წაშლა" : "Delete"}
                      className="h-8 w-8 shrink-0 rounded-full text-muted-foreground opacity-70 hover:text-destructive group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : view === "voice" ? (
        /* Voice Chat Mode — stays inside the floating widget on desktop and inside the modal on mobile */
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden px-6 py-6 text-center">
          {/* Bottom two-color gradient synced to voice volume */}
          <div
            aria-hidden="true"
            style={{
              transform: `scaleY(${(0.55 + voiceLevel * 1.15).toFixed(3)})`,
              opacity:
                voiceState === "listening"
                  ? 0.45 + voiceLevel * 0.55
                  : voiceState === "speaking"
                    ? 0.72
                    : 0.3,
              WebkitMaskImage:
                "linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, transparent 100%)",
              maskImage:
                "linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, transparent 100%)",
            }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44 origin-bottom bg-gradient-to-r from-[#19B5FE]/65 via-[#19B5FE]/40 to-[#7C3AED]/65 transition-[transform,opacity] duration-75 ease-out dark:from-[#5AC9F8]/55 dark:via-[#19B5FE]/35 dark:to-[#8B5CF6]/55"
          />

          <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              {voiceState === "listening" || voiceState === "speaking" ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute h-32 w-32 rounded-full animate-ping opacity-20",
                    voiceState === "listening"
                      ? "bg-breneo-blue"
                      : "bg-breneo-success",
                  )}
                />
              ) : null}
              <BreneoAiIllustration
                animated
                floating
                animationSrc={BRENEO_AI_ROTATE_ANIMATION_SRC}
                className="h-28 w-28"
                label="Breneo AI"
              />
            </div>

            <h3 className="mt-4 text-base font-semibold text-foreground">
              {greetingTitle}
            </h3>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              {voiceStatusText}
            </p>

            {voiceTranscript ? (
              <p className="mt-4 line-clamp-2 max-w-xs rounded-2xl bg-muted/70 px-3 py-1.5 text-xs text-foreground">
                “{voiceTranscript}”
              </p>
            ) : null}
            {voiceReply && voiceState !== "thinking" ? (
              <p className="mt-2 line-clamp-3 max-w-xs text-xs leading-relaxed text-muted-foreground">
                {voiceReply}
              </p>
            ) : null}
            {error ? (
              <div className="mt-3 flex flex-col items-center gap-1.5">
                <p className="text-xs text-rose-600 dark:text-rose-300">
                  {error}
                </p>
                {canRetry && onRetry ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                    className="h-7 gap-1.5 rounded-full px-3 text-xs"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {lang === "ka" ? "თავიდან ცდა" : "Retry"}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div
            className={cn(
              "relative z-10 flex items-center justify-center gap-5 pt-4",
              isMobile && "pb-[calc(2rem+env(safe-area-inset-bottom))]",
            )}
          >
            <Button
              type="button"
              size="icon"
              disabled={voiceState === "thinking" || sending}
              onClick={() => {
                if (voiceState === "listening") {
                  onStopVoiceRecording();
                } else {
                  onStartVoiceRecording();
                }
              }}
              aria-label={
                voiceState === "listening"
                  ? "Stop recording"
                  : "Start speaking"
              }
              className={cn(
                "h-14 w-14 rounded-full text-white shadow-md transition-transform active:scale-95",
                voiceState === "listening"
                  ? "bg-rose-500 hover:bg-rose-600"
                  : "bg-breneo-blue hover:bg-breneo-blue/90",
              )}
            >
              {voiceState === "thinking" ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <Mic className="h-6 w-6" />
              )}
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => {
                onEndVoiceCall();
                onViewChange("chat");
              }}
              aria-label={lang === "ka" ? "ხმოვანი ჩატის დახურვა" : "Close voice chat"}
              className="h-14 w-14 rounded-full border border-border bg-white/90 text-foreground shadow-sm hover:bg-muted dark:bg-[#2b2b2b]"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>
      ) : (
        /* Text Chat View */
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex min-h-full flex-col items-center justify-center py-4 text-center">
                <BreneoAiIllustration
                  animated
                  floating
                  animationSrc={BRENEO_AI_ROTATE_ANIMATION_SRC}
                  className="h-24 w-24"
                  label="Breneo AI"
                />
                <h3 className="mt-3 text-base font-semibold text-foreground">
                  {greetingTitle}
                </h3>
                <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-muted-foreground">
                  {greetingSubtitle}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const isTtsLoading = ttsLoadingId === msg.id;
                  const isTtsPlaying = ttsPlayingId === msg.id;
                  const showListenBtn =
                    !isUser && Boolean(msg.content.trim()) && Boolean(onToggleTts);

                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex items-end gap-2",
                        isUser ? "justify-end" : "justify-start",
                      )}
                    >
                      {!isUser ? (
                        <BreneoAiIllustration
                          animated={false}
                          className="h-7 w-7 shrink-0 rounded-full border border-border/50"
                        />
                      ) : null}
                      <div
                        className={cn(
                          "flex max-w-[85%] min-w-0 flex-col gap-1",
                          isUser ? "items-end" : "items-start",
                        )}
                      >
                        <div
                          className={cn(
                            "w-full min-w-0 break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                            isUser
                              ? "whitespace-pre-wrap rounded-br-md bg-breneo-blue text-white"
                              : "rounded-bl-md bg-[#F2F3F5] text-foreground dark:bg-[#333333]",
                          )}
                        >
                          {msg.content ? (
                            isUser ? (
                              msg.content
                            ) : (
                              <BreneoAiMarkdown content={msg.content} />
                            )
                          ) : (
                            <TypingDots />
                          )}
                        </div>
                        {showListenBtn ? (
                          <button
                            type="button"
                            onClick={() => onToggleTts?.(msg)}
                            aria-label={
                              isTtsPlaying
                                ? lang === "ka"
                                  ? "გაჩერება"
                                  : "Stop"
                                : lang === "ka"
                                  ? "მოსმენა"
                                  : "Listen"
                            }
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            {isTtsLoading ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>
                                  {lang === "ka" ? "მზადდება…" : "Loading…"}
                                </span>
                              </>
                            ) : isTtsPlaying ? (
                              <>
                                <Square className="h-2.5 w-2.5 fill-current" />
                                <span>
                                  {lang === "ka" ? "გაჩერება" : "Stop"}
                                </span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3 w-3" />
                                <span>
                                  {lang === "ka" ? "მოსმენა" : "Listen"}
                                </span>
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {error ? (
                  <div className="flex items-center gap-2 pl-9">
                    <p className="text-xs text-rose-600 dark:text-rose-300">
                      {error}
                    </p>
                    {canRetry && onRetry ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetry}
                        className="h-6 gap-1 rounded-full px-2.5 text-[11px]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {lang === "ka" ? "თავიდან ცდა" : "Retry"}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {/* Fixed Bottom Composer */}
          <form
            onSubmit={handleSubmit}
            className={cn(
              "shrink-0 border-t border-border bg-white px-4 pt-2.5 dark:bg-[#242424]",
              isMobile
                ? "pb-[calc(2rem+env(safe-area-inset-bottom))]"
                : "pb-3",
            )}
          >
            <div className="flex w-full items-center gap-2 overflow-x-auto pb-2.5 scrollbar-hide">
              {prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => onSendMessage(prompt)}
                  className="shrink-0 whitespace-nowrap rounded-xl border border-primary/25 bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition-colors hover:border-primary/40 hover:bg-primary/15 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <div className="flex flex-col rounded-2xl border border-border bg-muted/40 p-2.5 dark:bg-[#2b2b2b]">
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                enterKeyHint="send"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={
                  lang === "ka" ? "მიწერე Breneo AI-ს…" : "Message Breneo AI…"
                }
                disabled={sending}
                rows={3}
                className="min-h-[80px] max-h-40 w-full resize-none border-0 bg-transparent px-1.5 py-1 text-base shadow-none focus-visible:ring-0 md:text-sm"
              />
              <div className="flex items-center justify-end gap-1.5 pt-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onViewChange("voice")}
                  aria-label={lang === "ka" ? "ხმოვანი რეჟიმი" : "Voice mode"}
                  title={lang === "ka" ? "ხმოვანი რეჟიმი" : "Voice chat"}
                  className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Mic className="h-4 w-4" />
                </Button>
                <Button
                  type="submit"
                  size="icon"
                  disabled={!draft.trim() || sending}
                  aria-label={lang === "ka" ? "გაგზავნა" : "Send"}
                  className="h-9 w-9 shrink-0 rounded-full bg-breneo-blue text-white hover:bg-breneo-blue/90 disabled:opacity-40"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </form>
        </>
      )}
    </div>
  );
};
