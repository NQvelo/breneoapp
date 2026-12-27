import { useEffect } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { CheckCircle2, Clock, Loader2, Zap } from "@/components/icons";
import type { AtomSubmitResult } from "@/api/atoms";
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
import { useTranslation } from "@/contexts/LanguageContext";

const SPARKLES = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2;
  const distance = i % 2 === 0 ? 62 : 48;
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    size: i % 2 === 0 ? 8 : 5,
    color: i % 3 === 0 ? "#19B5FE" : i % 3 === 1 ? "#FFC107" : "#F97316",
  };
});

function formatElapsedTime(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function ResultBurstIllustration() {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return (
      <img
        src="/lovable-uploads/3dicons-flash-dynamic-color.png"
        alt=""
        className="h-28 w-28 object-contain"
      />
    );
  }

  return (
    <div className="relative flex h-32 w-32 items-center justify-center">
      {[0, 0.6].map((delay) => (
        <motion.span
          key={delay}
          className="absolute h-24 w-24 rounded-full bg-orange-400/25"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: [0.6, 1.5], opacity: [0.5, 0] }}
          transition={{
            duration: 1.8,
            delay: 0.3 + delay,
            repeat: Infinity,
            ease: "easeOut",
          }}
        />
      ))}

      {SPARKLES.map((s, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ width: s.size, height: s.size, backgroundColor: s.color }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
          animate={{
            x: s.x,
            y: s.y,
            scale: [0, 1.2, 0],
            opacity: [0, 1, 0],
          }}
          transition={{ duration: 0.9, delay: 0.25, ease: "easeOut" }}
        />
      ))}

      <motion.img
        src="/lovable-uploads/3dicons-flash-dynamic-color.png"
        alt=""
        className="relative h-28 w-28 object-contain drop-shadow-[0_8px_16px_rgba(249,115,22,0.35)]"
        initial={{ scale: 0, rotate: -30, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
      />
    </div>
  );
}

function AnimatedNumber({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const count = useMotionValue(reduceMotion ? value : 0);
  const rounded = useTransform(count, (v) => Math.round(v));

  useEffect(() => {
    if (reduceMotion) {
      count.set(value);
      return;
    }
    const controls = animate(count, value, {
      duration: 0.9,
      delay: 0.3,
      ease: "easeOut",
    });
    return () => controls.stop();
  }, [count, value, reduceMotion]);

  return <motion.span>{rounded}</motion.span>;
}

interface QuizResultModalProps {
  open: boolean;
  result: AtomSubmitResult | null;
  totalQuestions: number;
  elapsedSeconds: number;
  isSaving?: boolean;
  error?: string | null;
  onContinue?: () => void;
  onRetry?: () => void;
  onClose?: () => void;
}

export function QuizResultModal({
  open,
  result,
  totalQuestions,
  elapsedSeconds,
  isSaving = false,
  error = null,
  onContinue,
  onRetry,
  onClose,
}: QuizResultModalProps) {
  const t = useTranslation();
  const isMobile = useMobile();

  if (!result) return null;

  const correctCount =
    typeof result.correct_count === "number"
      ? result.correct_count
      : Array.isArray(result.results)
        ? result.results.filter((item) => item.is_correct).length
        : result.is_correct
          ? 1
          : 0;
  const totalCount =
    typeof result.total_questions === "number"
      ? result.total_questions
      : Array.isArray(result.results) && result.results.length > 0
        ? result.results.length
        : totalQuestions;
  const xpEarned = correctCount;
  const scorePercent =
    typeof result.score_percentage === "number"
      ? Math.round(result.score_percentage)
      : totalCount > 0
        ? Math.round((correctCount / totalCount) * 100)
        : 0;
  const shouldShowXp = result.passed && scorePercent >= 80;

  const title = result.passed
    ? t.atoms.correctStatus
    : `${t.atoms.incorrectStatus}`;
  const subtitle = result.passed
    ? t.atoms.passedToast
    : t.atoms.failedToast;

  const rows = [
    {
      key: "correct",
      icon: CheckCircle2,
      label: t.atoms.correctAnswer,
      value: (
        <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
          <AnimatedNumber value={correctCount} /> / {totalCount} ({scorePercent}
          %)
        </span>
      ),
    },
    ...(shouldShowXp
      ? [
          {
            key: "xp",
            icon: Zap,
            label: "XP",
            value: (
              <span className="text-sm font-semibold tabular-nums text-breneo-blue">
                +<AnimatedNumber value={xpEarned} /> XP
              </span>
            ),
          },
        ]
      : []),
    {
      key: "time",
      icon: Clock,
      label: "Time",
      value: (
        <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
          {formatElapsedTime(elapsedSeconds)}
        </span>
      ),
    },
  ];

  const handleOpenChange = (next: boolean) => {
    if (!next && !isSaving) {
      if (result.passed) {
        onContinue?.();
      } else {
        onClose?.();
      }
    }
  };

  const statsContent = (
    <div className="mt-3 space-y-2">
      {rows.map((row, i) => (
        <motion.div
          key={row.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.35 + i * 0.1 }}
          className="flex items-center justify-between rounded-2xl bg-black/[0.04] px-4 py-3 dark:bg-white/[0.05]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-gray-700 dark:text-gray-200">
            <row.icon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
            {row.label}
          </span>
          {row.value}
        </motion.div>
      ))}
      {error ? (
        <p className="pt-1 text-center text-xs text-destructive">{error}</p>
      ) : null}
    </div>
  );

  const footerButtons = result.passed ? (
    <Button
      type="button"
      variant="success"
      className={isMobile ? "w-full" : "flex-1"}
      disabled={isSaving}
      onClick={onContinue}
    >
      {isSaving ? (
        <>
          <Loader2 className="animate-spin" />
          {t.atoms.savingAnswer}
        </>
      ) : (
        t.atoms.quizDone
      )}
    </Button>
  ) : (
    <Button
      type="button"
      variant="default"
      className={isMobile ? "w-full" : "flex-1"}
      disabled={isSaving}
      onClick={onRetry}
    >
      {t.atoms.retryQuiz}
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
            <div className="mb-3 flex justify-center">
              <ResultBurstIllustration />
            </div>
            <DrawerTitle className="text-center">{title}</DrawerTitle>
            <DrawerDescription className="mt-1 text-center">
              {subtitle}
            </DrawerDescription>
          </DrawerHeader>
          <div className="px-6 pt-2">{statsContent}</div>
          <DrawerFooter className="flex-col gap-2 pt-8">
            {footerButtons}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm gap-0">
        <div className="mb-3 flex justify-center">
          <ResultBurstIllustration />
        </div>
        <DialogHeader className="space-y-1 text-left sm:text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{subtitle}</DialogDescription>
        </DialogHeader>
        {statsContent}
        <DialogFooter className="flex flex-row gap-2 pt-8 sm:space-x-0">
          {footerButtons}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
