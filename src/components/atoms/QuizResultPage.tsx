import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import type { AtomSubmitResult } from "@/api/atoms";
import { Clock, Target, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { formatQuizTimer } from "./quizAttempt";

interface QuizResultPageProps {
  // A depleted attempt ends before there is a score to submit.
  result: AtomSubmitResult | null;
  elapsedSeconds: number;
  isSaving: boolean;
  error: string | null;
  onContinue?: () => void;
  onRetry: () => void;
}

export function QuizResultPage({
  result, elapsedSeconds, isSaving, error, onContinue, onRetry,
}: QuizResultPageProps) {
  const { atoms: t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const passed = !!result?.passed;
  const correct = result?.correct_count ??
    result?.results?.filter((answer) => answer.is_correct).length ??
    (result?.is_correct ? 1 : 0);
  const score = Math.round(result?.score_percentage ?? 0);
  const earnedXp = passed && result.score_percentage >= 80 ? correct : 0;
  const title = !result ? t.outOfHearts : passed ? t.quizPassed : t.quizFinished;
  const illustration = !result ? "heart-front" : passed ? "trophy-iso" : "target-front";
  const stats = [
    {
      label: t.quizXp, value: earnedXp, Icon: Zap,
      color: "bg-[#00bff3] text-[#007da6] dark:text-[#39ccf4]",
    },
    {
      label: t.quizScore, value: `${score}%`, Icon: Target,
      color: "bg-emerald-400 text-emerald-700 dark:text-emerald-400",
    },
    {
      label: t.quizTime, value: formatQuizTimer(elapsedSeconds), Icon: Clock,
      color: "bg-violet-400 text-violet-700 dark:text-violet-400",
    },
  ];

  // Render outside the transformed story deck so this page fills the viewport.
  return createPortal(
    <main
      aria-labelledby="quiz-outcome"
      className="fixed inset-0 z-[60] flex h-dvh flex-col bg-[#eef3ff] text-foreground dark:bg-[#12141a]"
    >
      <div className="flex min-h-0 flex-1 overflow-y-auto px-5">
        <div className="m-auto flex w-full max-w-lg flex-col items-center py-8 text-center">
          <motion.div
            initial={reducedMotion ? false : { scale: 0.65, opacity: 0, rotate: -8 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 16 }}
            className="relative mb-5 grid size-[clamp(7rem,23dvh,13rem)] place-items-center"
          >
            <div className={cn("absolute inset-3 rounded-full blur-2xl",
              !result ? "bg-rose-300/40" : passed ? "bg-amber-300/40" : "bg-sky-300/40")} />
            <img
              src={`/lovable-uploads/3dicons-${illustration}-color.png`}
              alt=""
              className="relative size-full object-contain drop-shadow-lg"
            />
          </motion.div>
          <h1 ref={heading} tabIndex={-1} id="quiz-outcome" className="text-balance text-2xl font-bold tracking-tight outline-none sm:text-3xl">
            {title}
          </h1>
          {!passed && (
            <p className="mt-3 max-w-sm text-balance leading-relaxed text-muted-foreground">
              {result ? t.quizRetryHint : t.restartHint}
            </p>
          )}
          {result && (
            <dl className="mt-7 grid w-full grid-cols-3 gap-2 sm:gap-4">
              {stats.map(({ label, value, Icon, color }) => (
                <div key={label} className={cn("flex flex-col rounded-[1.15rem] p-[2px] sm:rounded-3xl sm:p-[3px]", color)}>
                  <dt className="py-1.5 text-xs font-bold uppercase text-slate-950 sm:py-2 sm:text-sm">
                    {label}
                  </dt>
                  <dd className="flex min-h-14 flex-1 items-center justify-center gap-1 rounded-2xl bg-white text-lg font-extrabold tabular-nums dark:bg-[#12141a] min-[375px]:text-xl sm:min-h-20 sm:gap-2 sm:rounded-[1.3rem] sm:text-2xl">
                    <Icon
                      aria-hidden="true"
                      className={cn("size-4 min-[375px]:size-5 sm:size-7", Icon === Zap && "fill-current")}
                      strokeWidth={2.5}
                    />
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
        </div>
      </div>
      <footer className="atom-action-footer-inner mx-auto flex w-full max-w-xl flex-col gap-2 px-5 pt-3 md:pb-6">
        <Button fullWidth loading={isSaving} onClick={passed ? onContinue : onRetry}
          className="bg-[#00bff3] font-semibold text-slate-950 hover:bg-[#39ccf4] dark:bg-[#00bff3] dark:hover:bg-[#39ccf4]">
          {isSaving ? t.savingAnswer : passed ? t.quizDone : t.restartQuiz}
        </Button>
        {!passed && onContinue && (
          <Button variant="ghost" fullWidth className="text-muted-foreground" disabled={isSaving} onClick={onContinue}>
            {t.closeLesson}
          </Button>
        )}
      </footer>
    </main>,
    document.body,
  );
}
