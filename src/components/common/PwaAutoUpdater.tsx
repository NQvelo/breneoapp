import { useEffect, useRef } from "react";
import { usePwaUpdate } from "@/hooks/usePwaUpdate";

export const PwaAutoUpdater = () => {
  const { isAppUpdateReady, applyUpdate } = usePwaUpdate();
  const updateAttempted = useRef(false);

  useEffect(() => {
    if (!isAppUpdateReady || updateAttempted.current) return;

    updateAttempted.current = true;
    void applyUpdate().catch((error: unknown) => {
      console.warn("[pwaUpdate] Automatic update failed:", error);
    });
  }, [isAppUpdateReady, applyUpdate]);

  return null;
};
