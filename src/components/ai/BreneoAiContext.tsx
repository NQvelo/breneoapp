import React, { createContext, useCallback, useContext, useState } from "react";

interface BreneoAiContextValue {
  isOpen: boolean;
  pendingPrompt: string | null;
  pendingView: "chat" | "voice" | null;
  openAi: () => void;
  openAiWithPrompt: (prompt: string) => void;
  openAiInVoice: () => void;
  clearPendingPrompt: () => void;
  clearPendingView: () => void;
  closeAi: () => void;
  toggleAi: () => void;
}

const BreneoAiContext = createContext<BreneoAiContextValue | null>(null);

export const BreneoAiProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [pendingView, setPendingView] = useState<"chat" | "voice" | null>(null);

  const openAi = useCallback(() => setIsOpen(true), []);
  const openAiWithPrompt = useCallback((prompt: string) => {
    const trimmed = prompt.trim();
    if (trimmed) {
      setPendingPrompt(trimmed);
    }
    setPendingView("chat");
    setIsOpen(true);
  }, []);
  const openAiInVoice = useCallback(() => {
    setPendingView("voice");
    setIsOpen(true);
  }, []);
  const clearPendingPrompt = useCallback(() => setPendingPrompt(null), []);
  const clearPendingView = useCallback(() => setPendingView(null), []);
  const closeAi = useCallback(() => setIsOpen(false), []);
  const toggleAi = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <BreneoAiContext.Provider
      value={{
        isOpen,
        pendingPrompt,
        pendingView,
        openAi,
        openAiWithPrompt,
        openAiInVoice,
        clearPendingPrompt,
        clearPendingView,
        closeAi,
        toggleAi,
      }}
    >
      {children}
    </BreneoAiContext.Provider>
  );
};

export function useBreneoAi(): BreneoAiContextValue {
  const ctx = useContext(BreneoAiContext);
  if (!ctx) {
    return {
      isOpen: false,
      pendingPrompt: null,
      pendingView: null,
      openAi: () => {},
      openAiWithPrompt: () => {},
      openAiInVoice: () => {},
      clearPendingPrompt: () => {},
      clearPendingView: () => {},
      closeAi: () => {},
      toggleAi: () => {},
    };
  }
  return ctx;
}
