import { useState, type ReactNode } from "react";
import { Loader2 } from "@/components/icons";
import type { AtomSubmitResult } from "@/api/atoms";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

function ActionFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-[120] border-t border-slate-200/80 bg-[#eef3ff] dark:border-white/10 dark:bg-[#12141a]",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-8 pt-10 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] md:px-5 md:py-4 md:pb-4">
        {children}
      </div>
    </div>
  );
}

interface QuizCardProps {
  question: string;
  options: [string, string, string];
  onSubmit: (selectedOptionIndex: 0 | 1 | 2) => Promise<AtomSubmitResult>;
  onComplete: (result: AtomSubmitResult) => void;
  onAnswered?: () => void;
  result?: AtomSubmitResult | null;
  onRetry?: () => void;
  onContinue?: () => void;
  className?: string;
  lessonLayout?: boolean;
}

export function QuizCard({
  question,
  options,
  onSubmit,
  onComplete,
  onAnswered,
  result = null,
  onRetry,
  onContinue,
  className,
  lessonLayout = false,
}: QuizCardProps) {
  const t = useTranslation();
  const [selectedIndex, setSelectedIndex] = useState<0 | 1 | 2 | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  const handleSelect = (index: 0 | 1 | 2) => {
    if (isSubmitting || result) return;
    setSelectedIndex(index);
    setSubmitError(null);
  };

  const handleSubmit = async () => {
    if (selectedIndex === null || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const submitResult = await onSubmit(selectedIndex);
      onAnswered?.();
      onComplete(submitResult);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save your answer.";
      setSubmitError(message);
      setIsSubmitting(false);
    }
  };

  const handleRetry = () => {
    setSelectedIndex(null);
    setIsSubmitting(false);
    setSubmitError(null);
    setShowAnswer(false);
    onRetry?.();
  };

  const submitButtonContent = isSubmitting ? (
    <>
      <Loader2 className="animate-spin" />
      {t.atoms.savingAnswer}
    </>
  ) : (
    t.atoms.checkAnswer
  );

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-4",
        lessonLayout && "flex-1",
        className,
      )}
    >
      <p
        className={cn(
          "text-xl font-semibold text-gray-800 dark:text-foreground",
          lessonLayout &&
            "text-center text-2xl text-gray-900 dark:text-white sm:text-3xl",
        )}
      >
        {question}
      </p>

      <div className={lessonLayout ? "grid grid-cols-1 gap-3" : "space-y-3"}>
        {options.map((option, index) => {
          const optionNumber = index + 1;
          const isSelected = selectedIndex === index;
          const isCorrectAnswer =
            (showAnswer || result?.passed) &&
            result?.correct_index === index;
          const isIncorrectSelection =
            !!result && !result.is_correct && isSelected;

          return (
            <button
              key={index}
              type="button"
              disabled={isSubmitting || !!result}
              onClick={() => handleSelect(index as 0 | 1 | 2)}
              className={cn(
                "w-full transition-all",
                lessonLayout
                  ? "flex min-h-[4.5rem] items-center gap-4 rounded-3xl border bg-white px-5 py-5 text-left shadow-sm dark:bg-[#242424]"
                  : isSelected
                    ? "rounded-lg border px-5 py-4 text-left border-[#00afea] bg-[#00afea]/10 dark:border-[#5AC9F8] dark:bg-[#00afea]/20"
                    : "rounded-lg border px-5 py-4 text-left border-blue-200 bg-[#eff9fc] hover:border-[#00afea]/50 dark:border-border dark:bg-muted dark:hover:border-[#00afea]",
                lessonLayout &&
                  !isSelected &&
                  !isIncorrectSelection &&
                  !isCorrectAnswer &&
                  "border-transparent hover:border-breneo-blue/30",
                lessonLayout &&
                  isSelected &&
                  !isIncorrectSelection &&
                  !isCorrectAnswer &&
                  "border-breneo-blue ring-2 ring-breneo-blue/20",
                lessonLayout &&
                  isIncorrectSelection &&
                  "border-amber-400 bg-amber-50 dark:bg-amber-400/10",
                lessonLayout &&
                  isCorrectAnswer &&
                  "border-green-400 bg-green-50 dark:bg-green-400/10",
                isSubmitting && "pointer-events-none opacity-70",
              )}
            >
              <div className="flex items-center gap-4">
                <div
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-xs font-medium",
                    lessonLayout
                      ? isSelected
                        ? "bg-breneo-blue text-white"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                      : isSelected
                        ? "bg-[#00afea] dark:bg-[#5AC9F8]"
                        : "bg-white dark:bg-gray-800",
                    lessonLayout &&
                      isIncorrectSelection &&
                      "bg-amber-200 dark:bg-amber-400/20",
                    lessonLayout &&
                      isCorrectAnswer &&
                      "bg-green-200 dark:bg-green-400/20",
                  )}
                >
                  <span
                    className={cn(
                      "text-xs font-medium",
                      lessonLayout
                        ? "text-gray-700 dark:text-gray-300"
                        : isSelected
                          ? "text-white"
                          : "text-gray-600 dark:text-gray-300",
                      lessonLayout &&
                        isIncorrectSelection &&
                        "text-amber-800 dark:text-amber-200",
                      lessonLayout &&
                        isCorrectAnswer &&
                        "text-green-800 dark:text-green-200",
                    )}
                  >
                    {optionNumber}
                  </span>
                </div>
                <span
                  className={cn(
                    "flex-1 text-left",
                    lessonLayout
                      ? "text-base font-medium text-gray-900 dark:text-white"
                      : isSelected
                        ? "font-medium text-[#00afea] dark:text-[#5AC9F8]"
                        : "text-gray-700 dark:text-foreground",
                  )}
                >
                  {option}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {submitError ? (
        <p className="text-sm text-destructive">{submitError}</p>
      ) : null}

      {result ? (
        <div className="flex flex-col gap-6 pb-40 md:pb-24">
          <div
            className={cn(
              "rounded-xl border p-4 text-sm",
              result.passed
                ? "border-green-300 bg-green-50 text-green-900 dark:border-green-400/30 dark:bg-green-400/10 dark:text-green-100"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100",
            )}
          >
            <p className="font-semibold">
              {result.passed
                ? t.atoms.correctStatus
                : `${t.atoms.incorrectStatus}.`}
            </p>
            <p className="mt-1 leading-5">
              {t.atoms.userFeedback}:{" "}
              {result.explanation ||
                (result.passed
                  ? t.atoms.passedToast
                  : t.atoms.failedToast)}
            </p>
            {showAnswer || result.passed ? (
              <p className="mt-2 leading-5">
                <span className="font-semibold">
                  {t.atoms.correctAnswer}:{" "}
                </span>
                {options[result.correct_index] ?? ""}
              </p>
            ) : null}
          </div>
          <ActionFooter className="md:hidden">
            {result.passed ? (
              <Button
                type="button"
                variant="success"
                fullWidth
                onClick={onContinue}
              >
                {t.atoms.continueLearning}
              </Button>
            ) : (
              <div className="grid w-full grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  disabled={showAnswer}
                  onClick={() => setShowAnswer(true)}
                >
                  {t.atoms.seeAnswer}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  fullWidth
                  onClick={handleRetry}
                >
                  {t.atoms.retryQuiz}
                </Button>
              </div>
            )}
          </ActionFooter>
          <ActionFooter className="hidden md:block">
            <div className="flex w-full items-center gap-3">
              {result.passed ? (
                <Button
                  type="button"
                  variant="success"
                  size="default"
                  fullWidth
                  onClick={onContinue}
                  className="md:flex-1"
                >
                  {t.atoms.continueLearning}
                </Button>
              ) : (
                <div className="grid w-full grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="default"
                    fullWidth
                    disabled={showAnswer}
                    onClick={() => setShowAnswer(true)}
                    className="md:flex-1"
                  >
                    {t.atoms.seeAnswer}
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="default"
                    fullWidth
                    onClick={handleRetry}
                    className="md:flex-1"
                  >
                    {t.atoms.retryQuiz}
                  </Button>
                </div>
              )}
            </div>
          </ActionFooter>
        </div>
      ) : lessonLayout ? (
        <ActionFooter>
            <Button
              type="button"
              variant="default"
              fullWidth
              disabled={selectedIndex === null || isSubmitting}
              onClick={handleSubmit}
              className="md:flex-1"
            >
              {submitButtonContent}
            </Button>
        </ActionFooter>
      ) : (
        <div className="mt-2">
          <Button
            type="button"
            variant="default"
            fullWidth
            disabled={selectedIndex === null || isSubmitting}
            onClick={handleSubmit}
          >
            {submitButtonContent}
          </Button>
        </div>
      )}
    </div>
  );
}
