import React, { useState } from "react";
import {
  AssessmentFooter,
  DynamicSkillTest,
  Question,
} from "@/components/skills/DynamicSkillTest";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
  DrawerClose,
} from "@/components/ui/drawer";
import { CheckCircle2, X } from "@/components/icons";
import { useTranslation } from "@/contexts/LanguageContext";
import { useNavigate } from "react-router-dom";
import { useMobile } from "@/hooks/use-mobile";
import { BreneoLogo } from "@/components/common/BreneoLogo";

/* ----------------------------- Progress Bar ----------------------------- */

const ProgressBar = ({
  phase,
  currentTechQ,
  currentSoftQ,
}: {
  phase: "career" | "assessment" | "finished";
  currentTechQ: Question | null;
  currentSoftQ: Question | null;
}) => {
  const stage =
    phase === "career" ? 1 : phase === "assessment" && currentTechQ ? 2 : 3;

  const steps = [
    { index: 1, name: "Interests" },
    { index: 2, name: "Tech Skills" },
    { index: 3, name: "Soft Skills" },
  ];

  const renderStep = (step: { index: number; name: string }) => {
    const isActive = stage >= step.index;
    const isCompleted = stage > step.index;
    return (
      <div className="flex-1 flex flex-col items-center min-w-[70px] md:min-w-[120px]">
        <div
          className={`h-2 md:h-3 w-full rounded-full transition-all duration-500 flex items-center justify-center ${
            isCompleted
              ? "bg-green-500 dark:bg-green-600"
              : isActive
                ? "bg-[#01bfff]"
                : "bg-white dark:bg-white/15"
          }`}
        ></div>
        <span
          className={`mt-2 text-xs md:text-sm font-semibold transition-colors duration-500 ${
            isCompleted
              ? "text-green-600 dark:text-green-400"
              : isActive
                ? "text-[#01bfff] dark:text-[#5AC9F8]"
                : "text-gray-500 dark:text-gray-400"
          }`}
        >
          {step.name}
        </span>
      </div>
    );
  };

  return (
    <div className="w-full max-w-[200px] md:max-w-[600px]">
      <div className="flex items-center justify-center gap-1.5 md:gap-2">
        {steps.map((step) => renderStep(step))}
      </div>
    </div>
  );
};

/* ----------------------------- Start Screen ----------------------------- */

const StartScreen = ({ onStart }: { onStart: () => void }) => {
  return (
    <div className="flex flex-col h-full md:h-auto w-full">
      {/* Header */}
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="w-40 h-40 md:w-56 md:h-56 mx-auto mb-8 flex items-center justify-center transition-all duration-500">
          <img
            src="/lovable-uploads/3dicons-puzzle-dynamic-color.png"
            alt="Puzzle"
            className="w-40 h-40 md:w-56 md:h-56 object-contain transition-transform duration-500 hover:scale-105"
          />
        </div>

        <h1 className="mb-4 text-3xl font-bold tracking-tight text-slate-900 transition-opacity duration-500 dark:text-white">
          Skill Assessment Test
        </h1>
        <p className="mx-auto max-w-2xl text-base leading-relaxed text-slate-600 transition-opacity duration-500 dark:text-slate-300">
          Discover your strengths and unlock personalized career opportunities.
          Our comprehensive assessment evaluates your technical skills, soft
          skills, and career interests to provide tailored recommendations.
        </p>
      </div>

      {/* Start Button */}
      <AssessmentFooter>
        <Button
          type="button"
          fullWidth
          className="h-auto min-h-14 whitespace-normal rounded-2xl px-4 py-3 text-center text-sm leading-snug sm:text-base"
          onClick={onStart}
        >
          Start the Test
        </Button>
      </AssessmentFooter>
    </div>
  );
};

/* ----------------------------- Skill Test Page ----------------------------- */

const SkillTestPage = () => {
  const navigate = useNavigate();
  const t = useTranslation();
  const [testStarted, setTestStarted] = useState(false);
  const [phase, setPhase] = useState<"career" | "assessment" | "finished">(
    "career",
  );
  const [currentTechQ, setCurrentTechQ] = useState<Question | null>(null);
  const [currentSoftQ, setCurrentSoftQ] = useState<Question | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const isMobile = useMobile();

  const handleCancel = () => {
    setIsCancelModalOpen(true);
  };

  const handleConfirmExit = () => {
    setIsCancelModalOpen(false);
    navigate(-1);
  };

  const handleStayHere = () => {
    setIsCancelModalOpen(false);
  };

  const layoutProps = {
    showSidebar: false,
    showHeader: false,
    background: "white" as const,
  };

  if (!testStarted) {
    return (
      <DashboardLayout {...layoutProps}>
        <div className="flex h-full w-full flex-col bg-[#eef3ff] text-slate-900 animate-in fade-in duration-500 dark:bg-[#12141a] dark:text-white">
          {/* Header: Logo, Progress Bar, Cancel Button - Same structure as test screen */}
          <div className="w-full grid grid-cols-[1fr_auto_1fr] md:grid-cols-3 items-center px-6 py-6 md:px-8 md:py-6 transition-all duration-300">
            {/* Breneo Logo - Left Column */}
            <div className="flex justify-start items-center">
              {!logoLoaded && !imageError && (
                <div className="h-6 w-6 md:w-24 bg-gray-200 dark:bg-gray-700 animate-pulse rounded flex items-center justify-center">
                  <span className="text-xs text-gray-400 hidden md:inline">
                    Loading...
                  </span>
                </div>
              )}
              <img
                src="/lovable-uploads/breneo-only-logo.png"
                alt="Breneo Logo"
                className={`h-7 w-7 md:hidden object-contain transition-opacity duration-300 ${
                  logoLoaded ? "opacity-100" : "opacity-0"
                }`}
                onLoad={() => setLogoLoaded(true)}
                onError={() => {
                  setImageError(true);
                  setLogoLoaded(true);
                }}
              />
              <BreneoLogo
                className={`hidden md:block h-6 transition-opacity duration-300 ${
                  logoLoaded ? "opacity-100" : "opacity-0"
                }`}
                onLoad={() => setLogoLoaded(true)}
                onError={() => {
                  setImageError(true);
                  setLogoLoaded(true);
                }}
              />
              {imageError && (
                <div className="h-6 w-6 md:w-24 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded flex items-center justify-center">
                  <span className="text-xs text-gray-600 dark:text-gray-400 hidden md:inline">
                    Breneo
                  </span>
                </div>
              )}
            </div>

            {/* Empty Center Column (for consistency with test screen) */}
            <div className="flex justify-center items-center">
              {/* Empty on start screen */}
            </div>

            {/* Cancel Button - Right Column */}
            <div className="flex justify-end items-center">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleCancel}
                aria-label={t.common.cancel}
                title={t.common.cancel}
                className="rounded-full bg-gray-200 text-gray-500 transition-colors hover:bg-gray-300 hover:text-gray-700 dark:bg-border/50 dark:text-gray-400 dark:hover:bg-border/70 dark:hover:text-gray-200"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Content - Same container as test screen */}
          <div className="w-full flex-1 overflow-y-auto px-5 pb-28 pt-6">
            <div className="mx-auto flex h-full min-h-full w-full max-w-xl flex-col justify-center transition-opacity duration-500">
              <div className="w-full flex-1 md:h-auto">
                <StartScreen onStart={() => setTestStarted(true)} />
              </div>
            </div>
          </div>
        </div>

        {/* Cancel Confirmation Modal - Start Screen */}
        {isMobile ? (
          <Drawer open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
            <DrawerContent>
              <DrawerHeader className="pb-0">
                <DrawerTitle>Are you sure?</DrawerTitle>
              </DrawerHeader>
              <div className="px-6 pb-0">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Your progress will be lost if you exit the test.
                </p>
              </div>
              <DrawerFooter className="flex flex-col gap-2 pt-10">
                <Button
                  onClick={handleStayHere}
                  className="w-full bg-primary hover:opacity-90"
                >
                  Stay Here
                </Button>
                <Button
                  onClick={handleConfirmExit}
                  variant="ghost"
                  className="w-full border-0"
                >
                  Exit
                </Button>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
        ) : (
          <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
            <DialogContent className="max-w-sm gap-0">
              <DialogHeader>
                <DialogTitle>Are you sure?</DialogTitle>
              </DialogHeader>
              <p className="px-0 text-sm text-gray-600 dark:text-gray-400">
                Your progress will be lost if you exit the test.
              </p>
              <DialogFooter className="flex flex-col gap-2 pt-10 sm:flex-col sm:space-x-0">
                <Button
                  type="button"
                  onClick={handleStayHere}
                  fullWidth
                >
                  Stay Here
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirmExit}
                  variant="ghost"
                  fullWidth
                >
                  Exit
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout {...layoutProps}>
      <div className="flex h-full w-full flex-col bg-[#eef3ff] text-slate-900 animate-in fade-in duration-500 dark:bg-[#12141a] dark:text-white">
        {/* Header: Logo, Progress Bar, Cancel Button */}
        <div className="w-full grid grid-cols-[1fr_auto_1fr] md:grid-cols-3 items-center px-6 py-6 md:px-8 md:py-6 transition-all duration-300">
          {/* Breneo Logo - Left Column */}
          <div className="flex justify-start items-center">
            {!logoLoaded && !imageError && (
              <div className="h-6 w-6 md:w-24 bg-gray-200 dark:bg-gray-700 animate-pulse rounded flex items-center justify-center">
                <span className="text-xs text-gray-400 hidden md:inline">
                  Loading...
                </span>
              </div>
            )}
            <img
              src="/lovable-uploads/breneo-only-logo.png"
              alt="Breneo Logo"
              className={`h-7 w-7 md:hidden object-contain transition-opacity duration-300 ${
                logoLoaded ? "opacity-100" : "opacity-0"
              }`}
              onLoad={() => setLogoLoaded(true)}
              onError={() => {
                setImageError(true);
                setLogoLoaded(true);
              }}
            />
            <BreneoLogo
              className={`hidden md:block h-6 transition-opacity duration-300 ${
                logoLoaded ? "opacity-100" : "opacity-0"
              }`}
              onLoad={() => setLogoLoaded(true)}
              onError={() => {
                setImageError(true);
                setLogoLoaded(true);
              }}
            />
            {imageError && (
              <div className="h-6 w-6 md:w-24 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded flex items-center justify-center">
                <span className="text-xs text-gray-600 dark:text-gray-400 hidden md:inline">
                  Breneo
                </span>
              </div>
            )}
          </div>

          {/* Progress Bar - Center Column */}
          <div className="flex justify-center items-center">
            <ProgressBar
              phase={phase}
              currentTechQ={currentTechQ}
              currentSoftQ={currentSoftQ}
            />
          </div>

          {/* Cancel Button - Right Column */}
          <div className="flex justify-end items-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCancel}
              aria-label={t.common.cancel}
              title={t.common.cancel}
              className="rounded-full bg-gray-200 text-gray-500 transition-colors hover:bg-gray-300 hover:text-gray-700 dark:bg-border/50 dark:text-gray-400 dark:hover:bg-border/70 dark:hover:text-gray-200"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Test Content - Fully Stretched */}
        <div className="w-full flex-1 overflow-y-auto px-5 pb-28 pt-6">
          <div className="mx-auto flex h-full min-h-full w-full max-w-xl flex-col justify-start transition-opacity duration-500">
            <div className="w-full flex-1 md:h-auto transition-all duration-500">
              <DynamicSkillTest
                onPhaseChange={setPhase}
                onTechQChange={setCurrentTechQ}
                onSoftQChange={setCurrentSoftQ}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Confirmation Modal */}
      {isMobile ? (
        <Drawer open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
          <DrawerContent>
            <DrawerHeader className="pb-0">
              <DrawerTitle>Are you sure?</DrawerTitle>
            </DrawerHeader>
            <div className="px-6">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Your progress will be lost if you exit the test.
              </p>
            </div>
            <DrawerFooter className="flex flex-col gap-2 pt-10">
              <Button
                onClick={handleStayHere}
                className="w-full bg-primary hover:opacity-90"
              >
                Stay Here
              </Button>
              <Button
                onClick={handleConfirmExit}
                variant="ghost"
                className="w-full border-0"
              >
                Exit
              </Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
          <DialogContent className="max-w-sm gap-0">
            <DialogHeader>
              <DialogTitle className="text-center">Are you sure?</DialogTitle>
            </DialogHeader>
            <p className="text-center text-sm text-gray-600 dark:text-gray-400">
              Your progress will be lost if you exit the test.
            </p>
            <DialogFooter className="flex flex-col gap-2 pt-10 sm:flex-col sm:space-x-0">
              <Button
                type="button"
                onClick={handleStayHere}
                fullWidth
              >
                Stay Here
              </Button>
              <Button
                type="button"
                onClick={handleConfirmExit}
                variant="ghost"
                fullWidth
              >
                Exit
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </DashboardLayout>
  );
};

export default SkillTestPage;
