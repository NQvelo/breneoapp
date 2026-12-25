import React, { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "@/components/icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { useMobile } from "@/hooks/use-mobile";
import {
  confirmExternalApplication,
} from "@/api/jobs/jobApplicationsApi";
import { MY_APPLICATIONS_QUERY_KEY } from "@/hooks/useMyApplications";
import {
  clearPendingExternalApply,
  hasPendingExternalApply,
} from "@/lib/pendingExternalApply";
import { useTranslation } from "@/contexts/LanguageContext";
import { trackEvent } from "@/lib/analytics";

interface ExternalApplyConfirmDialogProps {
  jobId: string;
  /** Logged in, job loaded, and it is an external (fetched) job. */
  enabled: boolean;
  alreadyApplied: boolean;
}

/**
 * Asks "Did you apply?" when the user returns from an external apply page
 * (see `markExternalApplyStarted`). Yes → saved to Applied Jobs; No → nothing.
 */
export function ExternalApplyConfirmDialog({
  jobId,
  enabled,
  alreadyApplied,
}: ExternalApplyConfirmDialogProps) {
  const t = useTranslation();
  const isMobile = useMobile();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const leftPageRef = useRef(false);

  const shouldPrompt = useCallback(
    () => enabled && !alreadyApplied && hasPendingExternalApply(jobId),
    [enabled, alreadyApplied, jobId],
  );

  useEffect(() => {
    if (!enabled) return;
    if (alreadyApplied && hasPendingExternalApply(jobId)) {
      clearPendingExternalApply();
      return;
    }
    // Came back to this page via navigation / reload after leaving to the apply site.
    if (shouldPrompt()) setOpen(true);
  }, [enabled, alreadyApplied, jobId, shouldPrompt]);

  useEffect(() => {
    if (!enabled) return;
    // Apply page opened in a new tab: prompt once this tab is visible again.
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (hasPendingExternalApply(jobId)) leftPageRef.current = true;
        return;
      }
      if (leftPageRef.current && shouldPrompt()) {
        leftPageRef.current = false;
        setOpen(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [enabled, jobId, shouldPrompt]);

  const confirmMutation = useMutation({
    mutationFn: () => confirmExternalApplication(jobId),
    onSuccess: () => {
      trackEvent("job_application_submitted", {
        job_id: String(jobId),
        method: "external_confirmed",
      });
      clearPendingExternalApply();
      setOpen(false);
      toast.success(t.jobs.applied);
      void queryClient.invalidateQueries({ queryKey: MY_APPLICATIONS_QUERY_KEY });
    },
    onError: (err: Error) => {
      toast.error(err.message || t.jobs.markApplyFailed);
    },
  });

  const handleNo = () => {
    clearPendingExternalApply();
    setOpen(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && !confirmMutation.isPending) handleNo();
  };

  const illustration = (
    <img
      src="/lovable-uploads/jobs-3d.png"
      alt=""
      className="h-32 w-32 object-contain"
    />
  );

  const noButton = (
    <Button
      type="button"
      variant="ghost"
      className={isMobile ? "w-full" : "flex-1"}
      onClick={handleNo}
      disabled={confirmMutation.isPending}
    >
      {t.common.no}
    </Button>
  );

  const yesButton = (
    <Button
      type="button"
      className={isMobile ? "w-full" : "flex-1"}
      onClick={() => confirmMutation.mutate()}
      disabled={confirmMutation.isPending}
    >
      {confirmMutation.isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        t.common.yes
      )}
    </Button>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent className="border-none bg-white dark:bg-background">
          <DrawerHeader
            closeButtonPosition="top-right"
            className="items-center pb-0 text-center"
          >
            <div className="mb-3 flex justify-center">{illustration}</div>
            <DrawerTitle className="text-center">
              {t.jobs.didYouApplyTitle}
            </DrawerTitle>
            <DrawerDescription className="mt-1 text-center">
              {t.jobs.didYouApplyDescription}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerFooter className="flex-col gap-2 pt-10">
            {yesButton}
            {noButton}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  const buttons = (
    <>
      {noButton}
      {yesButton}
    </>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm gap-0">
        <div className="mb-3 flex justify-center">{illustration}</div>
        <DialogHeader className="space-y-1 text-left sm:text-left">
          <DialogTitle>{t.jobs.didYouApplyTitle}</DialogTitle>
          <DialogDescription>{t.jobs.didYouApplyDescription}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex flex-row gap-2 pt-10 sm:space-x-0">
          {buttons}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
