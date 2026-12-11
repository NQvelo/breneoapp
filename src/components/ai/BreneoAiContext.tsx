import React, { createContext, useCallback, useContext, useState } from "react";

interface BreneoAiContextValue {
  isOpen: boolean;
  openAi: () => void;
  closeAi: () => void;
  toggleAi: () => void;
}

const BreneoAiContext = createContext<BreneoAiContextValue | null>(null);

export const BreneoAiProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const openAi = useCallback(() => setIsOpen(true), []);
  const closeAi = useCallback(() => setIsOpen(false), []);
  const toggleAi = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <BreneoAiContext.Provider value={{ isOpen, openAi, closeAi, toggleAi }}>
      {children}
    </BreneoAiContext.Provider>
  );
};

export function useBreneoAi(): BreneoAiContextValue {
  const ctx = useContext(BreneoAiContext);
  if (!ctx) {
    return {
      isOpen: false,
      openAi: () => {},
      closeAi: () => {},
      toggleAi: () => {},
    };
  }
  return ctx;
}
