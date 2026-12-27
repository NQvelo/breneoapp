import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight, Clock, Loader2 } from "@/components/icons";
import {
  normalizeQuizQuestions,
  type AtomCheckQuestionResult,
  type AtomQuiz,
  type AtomQuizOptionIndex,
  type AtomSubmitResult,
} from "@/api/atoms";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { QuizResultModal } from "./QuizResultModal";

export const QUESTION_DURATION_SECONDS = 30; // 0.5 min per question

export interface QuizTimerState {
  timeLeft: number;
  totalSeconds: number;
  questionIndex: number;
  totalQuestions: number;
  isStopped: boolean;
}

export function formatQuizTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object") {
    const response = (
      error as {
        response?: { data?: { detail?: unknown; error?: unknown; message?: unknown } };
      }
    ).response;
    const data = response?.data;
    if (typeof data?.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error;
    }
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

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
        "fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-[#eef3ff] dark:border-white/10 dark:bg-[#12141a]",
        className,
      )}
    >
      <div className="atom-action-footer-inner mx-auto flex w-full max-w-xl items-center gap-3 px-4 pt-3 md:px-5 md:py-3.5">
        {children}
      </div>
    </div>
  );
}

interface QuizCardProps {
  quiz: AtomQuiz;
  fallbackQuestion?: string;
  onSubmit: (selectedIndexes: AtomQuizOptionIndex[]) => Promise<AtomSubmitResult>;
  onCheckQuestion?: (
    questionIndex: number,
    selectedOptionIndex: AtomQuizOptionIndex,
  ) => Promise<AtomCheckQuestionResult>;
  onComplete: (result: AtomSubmitResult) => void | Promise<void>;
  onAnswered?: () => void;
  onTimerChange?: (state: QuizTimerState | null) => void;
  onTimeUp?: () => void;
  result?: AtomSubmitResult | null;
  onRetry?: () => void;
  onContinue?: () => void;
  className?: string;
  lessonLayout?: boolean;
}

export function QuizCard({
  quiz,
  fallbackQuestion,
  onSubmit,
  onCheckQuestion,
  onComplete,
  onAnswered,
  onTimerChange,
  onTimeUp,
  result = null,
  onRetry,
  onContinue,
  className,
  lessonLayout = false,
}: QuizCardProps) {
  const t = useTranslation();
  const questions = useMemo(() => normalizeQuizQuestions(quiz), [quiz]);
  const isMultiQuestion = questions.length > 1;

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedIndexes, setSelectedIndexes] = useState<
    (AtomQuizOptionIndex | null)[]
  >(() => questions.map(() => null));
  const [timeLeft, setTimeLeft] = useState(QUESTION_DURATION_SECONDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [localResult, setLocalResult] = useState<AtomSubmitResult | null>(null);
  const [checkedResults, setCheckedResults] = useState<
    Record<number, AtomCheckQuestionResult>
  >({});
  const [checkingQuestionIndex, setCheckingQuestionIndex] = useState<
    number | null
  >(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [isSavingOnDone, setIsSavingOnDone] = useState(false);
  const [hasSavedToBackend, setHasSavedToBackend] = useState(false);
  const quizStartRef = useRef<number>(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const activeResult = result ?? localResult;
  const isLastQuestion = currentQuestionIndex >= questions.length - 1;
  const activeQuestion = questions[currentQuestionIndex];
  const currentSelection = selectedIndexes[currentQuestionIndex] ?? null;
  const isCurrentAnswered = currentSelection !== null;
  const isCheckingCurrent = checkingQuestionIndex === currentQuestionIndex;

  const answeredCount = selectedIndexes.filter((idx) => idx !== null).length;
  const allAnswered =
    questions.length > 0 &&
    selectedIndexes.length === questions.length &&
    selectedIndexes.every((idx) => idx !== null);

  const firstUnansweredIndex = selectedIndexes.findIndex((idx) => idx === null);

  const hasLocalAnswerKey =
    typeof activeQuestion?.correct_index === "number" &&
    activeQuestion.correct_index >= 0;

  const currentFeedback = useMemo(() => {
    const remote = checkedResults[currentQuestionIndex];
    if (remote) {
      return {
        is_correct: remote.is_correct,
        correct_index: remote.correct_index,
        explanation: remote.explanation,
      };
    }

    if (
      hasLocalAnswerKey &&
      currentSelection !== null &&
      typeof activeQuestion?.correct_index === "number"
    ) {
      return {
        is_correct: currentSelection === activeQuestion.correct_index,
        correct_index: activeQuestion.correct_index,
        explanation: activeQuestion.explanation ?? "",
      };
    }

    return null;
  }, [
    checkedResults,
    currentQuestionIndex,
    hasLocalAnswerKey,
    currentSelection,
    activeQuestion,
  ]);

  // Reset quiz state whenever questions change
  useEffect(() => {
    setCurrentQuestionIndex(0);
    setSelectedIndexes(questions.map(() => null));
    setTimeLeft(QUESTION_DURATION_SECONDS);
    setSubmitError(null);
    setShowAnswer(false);
    setLocalResult(null);
    setCheckedResults({});
    setCheckingQuestionIndex(null);
    setCheckError(null);
    setIsSavingOnDone(false);
    setHasSavedToBackend(false);
    quizStartRef.current = Date.now();
    setElapsedSeconds(0);
  }, [questions]);

  // Reset 30s countdown whenever moving to another question
  useEffect(() => {
    if (activeResult) return;
    setTimeLeft(QUESTION_DURATION_SECONDS);
  }, [currentQuestionIndex, activeResult]);

  // Notify parent header of live timer state
  useEffect(() => {
    if (!onTimerChange) return;
    if (activeResult || questions.length === 0) {
      onTimerChange(null);
      return;
    }

    onTimerChange({
      timeLeft,
      totalSeconds: QUESTION_DURATION_SECONDS,
      questionIndex: currentQuestionIndex,
      totalQuestions: questions.length,
      isStopped: isCurrentAnswered || isSubmitting,
    });
  }, [
    onTimerChange,
    timeLeft,
    currentQuestionIndex,
    questions.length,
    isCurrentAnswered,
    isSubmitting,
    activeResult,
  ]);

  useEffect(() => {
    if (!onTimerChange) return;
    return () => {
      onTimerChange(null);
    };
  }, [onTimerChange]);

  const submitAnswers = useCallback(
    async (answers: AtomQuizOptionIndex[]) => {
      if (isSubmitting) return null;

      setIsSubmitting(true);
      setSubmitError(null);

      try {
        setElapsedSeconds(
          Math.max(1, Math.round((Date.now() - quizStartRef.current) / 1000)),
        );
        const submitResult = await onSubmit(answers);
        setLocalResult(submitResult);
        setHasSavedToBackend(true);
        onAnswered?.();
        await onComplete(submitResult);
        return submitResult;
      } catch (error) {
        setSubmitError(
          getApiErrorMessage(error, "Failed to save your answer."),
        );
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, onSubmit, onAnswered, onComplete],
  );

  const buildPreviewResultFromChecks = useCallback((): AtomSubmitResult | null => {
    if (questions.length === 0) return null;

    const perQuestion = questions.map((question, index) => {
      const checked = checkedResults[index];
      if (checked) {
        return {
          question_index: index,
          is_correct: checked.is_correct,
          correct_index: checked.correct_index,
          explanation: checked.explanation,
        };
      }
      if (
        typeof question.correct_index === "number" &&
        question.correct_index >= 0 &&
        selectedIndexes[index] !== null
      ) {
        return {
          question_index: index,
          is_correct: selectedIndexes[index] === question.correct_index,
          correct_index: question.correct_index,
          explanation: question.explanation ?? "",
        };
      }
      return null;
    });

    if (perQuestion.some((item) => item === null)) return null;

    const results = perQuestion as NonNullable<(typeof perQuestion)[number]>[];
    const correctCount = results.filter((item) => item.is_correct).length;
    const totalQuestions = results.length;
    const scorePercentage =
      totalQuestions > 0 ? (correctCount / totalQuestions) * 100 : 0;
    const passed = scorePercentage >= 80;

    return {
      atom_id: checkedResults[0]?.atom_id ?? 0,
      profession_id: 0,
      score_percentage: scorePercentage,
      is_completed: passed,
      requires_retake: !passed,
      passed,
      is_correct: results[0]?.is_correct ?? false,
      correct_index: results[0]?.correct_index ?? 0,
      explanation: results[0]?.explanation ?? "",
      correct_count: correctCount,
      total_questions: totalQuestions,
      results,
      last_attempted_at: new Date().toISOString(),
    };
  }, [questions, checkedResults, selectedIndexes]);

  const handleSubmit = useCallback(async () => {
    if (!allAnswered || isSubmitting) return;

    const preview = buildPreviewResultFromChecks();
    if (preview) {
      setElapsedSeconds(
        Math.max(1, Math.round((Date.now() - quizStartRef.current) / 1000)),
      );
      setSubmitError(null);
      setLocalResult(preview);
      setHasSavedToBackend(false);
      onAnswered?.();
      return;
    }

    await submitAnswers(selectedIndexes as AtomQuizOptionIndex[]);
  }, [
    allAnswered,
    isSubmitting,
    buildPreviewResultFromChecks,
    selectedIndexes,
    submitAnswers,
    onAnswered,
  ]);

  const handleDone = useCallback(async () => {
    if (isSavingOnDone) return;

    if (hasSavedToBackend || !allAnswered) {
      onContinue?.();
      return;
    }

    setIsSavingOnDone(true);
    setSubmitError(null);

    try {
      const submitResult = await onSubmit(
        selectedIndexes as AtomQuizOptionIndex[],
      );
      setLocalResult(submitResult);
      setHasSavedToBackend(true);
      await onComplete(submitResult);
      onContinue?.();
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, "Failed to save your answer."));
    } finally {
      setIsSavingOnDone(false);
    }
  }, [
    isSavingOnDone,
    hasSavedToBackend,
    allAnswered,
    onContinue,
    onSubmit,
    selectedIndexes,
    onComplete,
  ]);

  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  const handleTimeoutRef = useRef<() => void>(() => {});
  handleTimeoutRef.current = () => {
    if (activeResult || isSubmitting || isCurrentAnswered) return;

    if (onTimeUp) {
      onTimeUp();
      return;
    }

    if (isLastQuestion && allAnswered) {
      void handleSubmitRef.current();
    }
  };

  // Per-question 0.5 min (30s) timer — stops immediately when user taps an answer
  useEffect(() => {
    if (
      activeResult ||
      isSubmitting ||
      isCurrentAnswered ||
      questions.length === 0
    ) {
      return;
    }

    const timerId = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          window.setTimeout(() => handleTimeoutRef.current(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [
    currentQuestionIndex,
    activeResult,
    isSubmitting,
    isCurrentAnswered,
    questions.length,
  ]);

  const handleSelect = (
    questionIndex: number,
    optionIndex: AtomQuizOptionIndex,
  ) => {
    // Lock answer: user cannot change their answer after selecting
    if (
      isSubmitting ||
      activeResult ||
      selectedIndexes[questionIndex] !== null
    ) {
      return;
    }

    const nextIndexes = [...selectedIndexes];
    nextIndexes[questionIndex] = optionIndex;
    setSelectedIndexes(nextIndexes);
    setSubmitError(null);
    setCheckError(null);

    if (onCheckQuestion && !hasLocalAnswerKey) {
      setCheckingQuestionIndex(questionIndex);
      void onCheckQuestion(questionIndex, optionIndex)
        .then((checkResult) => {
          setCheckedResults((prev) => ({
            ...prev,
            [questionIndex]: checkResult,
          }));
        })
        .catch((error) => {
          setCheckError(
            getApiErrorMessage(error, "Failed to check your answer."),
          );
        })
        .finally(() => {
          setCheckingQuestionIndex((prev) =>
            prev === questionIndex ? null : prev,
          );
        });
      return;
    }

    // For legacy single-question quizzes without local answer keys or check endpoint,
    // submit immediately so the backend returns correctness and explanation right away.
    if (!isMultiQuestion && !hasLocalAnswerKey) {
      void submitAnswers([optionIndex]);
    }
  };

  const handlePreviousQuestion = () => {
    if (currentQuestionIndex <= 0 || isSubmitting) return;
    setCheckError(null);
    setCurrentQuestionIndex((prev) => prev - 1);
  };

  const handleNextQuestion = () => {
    if (isLastQuestion || isSubmitting) return;
    setCheckError(null);
    setCurrentQuestionIndex((prev) => Math.min(prev + 1, questions.length - 1));
  };

  const handleRetry = () => {
    setCurrentQuestionIndex(0);
    setSelectedIndexes(questions.map(() => null));
    setTimeLeft(QUESTION_DURATION_SECONDS);
    setIsSubmitting(false);
    setSubmitError(null);
    setShowAnswer(false);
    setLocalResult(null);
    setCheckedResults({});
    setCheckingQuestionIndex(null);
    setCheckError(null);
    setIsSavingOnDone(false);
    setHasSavedToBackend(false);
    quizStartRef.current = Date.now();
    setElapsedSeconds(0);
    onRetry?.();
  };

  const scorePercentage =
    typeof activeResult?.score_percentage === "number"
      ? Math.round(activeResult.score_percentage)
      : null;
  const correctCount =
    typeof activeResult?.correct_count === "number"
      ? activeResult.correct_count
      : Array.isArray(activeResult?.results)
        ? activeResult.results.filter((item) => item.is_correct).length
        : undefined;
  const totalCount =
    typeof activeResult?.total_questions === "number"
      ? activeResult.total_questions
      : Array.isArray(activeResult?.results) && activeResult.results.length > 0
        ? activeResult.results.length
        : questions.length;

  const canRetry = Boolean(
    activeResult && (activeResult.requires_retake || !activeResult.passed),
  );

  const isLowTime = timeLeft <= 10;
  const isTimeUp = timeLeft === 0;
  const timerPercent = Math.round((timeLeft / QUESTION_DURATION_SECONDS) * 100);

  const submitButtonContent = isSubmitting ? (
    <>
      <Loader2 className="animate-spin" />
      {t.atoms.savingAnswer}
    </>
  ) : isMultiQuestion ? (
    `${t.atoms.checkAnswer} (${answeredCount}/${questions.length})`
  ) : (
    t.atoms.checkAnswer
  );

  const resultActions = activeResult ? (
    activeResult.passed ? (
      <Button
        type="button"
        variant="success"
        fullWidth
        onClick={onContinue}
        className={lessonLayout ? "md:flex-1" : undefined}
      >
        {t.atoms.continueLearning}
      </Button>
    ) : canRetry ? (
      <div className="grid w-full grid-cols-2 gap-3">
        <Button
          type="button"
          variant="secondary"
          fullWidth
          disabled={showAnswer}
          onClick={() => setShowAnswer(true)}
          className={lessonLayout ? "md:flex-1" : undefined}
        >
          {t.atoms.seeAnswer}
        </Button>
        <Button
          type="button"
          variant="default"
          fullWidth
          onClick={handleRetry}
          className={lessonLayout ? "md:flex-1" : undefined}
        >
          {t.atoms.retryQuiz}
        </Button>
      </div>
    ) : null
  ) : null;

  const questionFooterActions = isMultiQuestion ? (
    <div className="flex w-full items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        disabled={currentQuestionIndex === 0 || isSubmitting}
        onClick={handlePreviousQuestion}
        aria-label={t.atoms.previousStep}
        className="border-gray-300 bg-gray-50 text-gray-900 hover:bg-gray-100 hover:text-gray-900 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 dark:hover:text-white"
      >
        <ChevronLeft className="h-5 w-5" />
      </Button>
      {isLastQuestion ? (
        <Button
          type="button"
          variant="default"
          fullWidth
          disabled={!allAnswered || isSubmitting}
          onClick={handleSubmit}
          className="min-w-0 flex-1"
        >
          {submitButtonContent}
        </Button>
      ) : (
        <Button
          type="button"
          variant="default"
          fullWidth
          disabled={!isCurrentAnswered || isSubmitting}
          onClick={handleNextQuestion}
          className="min-w-0 flex-1"
        >
          {t.atoms.nextCard}
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      )}
    </div>
  ) : (
    <Button
      type="button"
      variant="default"
      fullWidth
      disabled={!allAnswered || isSubmitting}
      onClick={handleSubmit}
      className={lessonLayout ? "md:flex-1" : undefined}
    >
      {submitButtonContent}
    </Button>
  );

  // Results modal styled like XpGainedModal (no inline result summary)
  if (activeResult) {
    return (
      <QuizResultModal
        open={Boolean(activeResult)}
        result={activeResult}
        totalQuestions={questions.length}
        elapsedSeconds={elapsedSeconds}
        isSaving={isSavingOnDone}
        error={submitError}
        onContinue={() => void handleDone()}
        onRetry={handleRetry}
        onClose={() => void handleDone()}
      />
    );
  }

  // Active quiz view (one question at a time)
  const questionTitle =
    activeQuestion?.question ||
    fallbackQuestion ||
    t.atoms.quizDefaultQuestion;

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-5",
        lessonLayout && "flex-1",
        className,
      )}
    >
      {/* Inline timer bar only when parent header does not render it */}
      {!onTimerChange ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {isMultiQuestion
                ? `Question ${currentQuestionIndex + 1} / ${questions.length}`
                : "Quiz"}
            </span>

            <div
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
                isTimeUp
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : isLowTime
                    ? "border-amber-400/50 bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"
                    : "border-border bg-white/80 text-foreground dark:bg-white/5",
              )}
              role="timer"
              aria-live="off"
              aria-label={`${timeLeft} seconds remaining`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{formatQuizTimer(timeLeft)}</span>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-1000 ease-linear",
                isTimeUp
                  ? "bg-destructive"
                  : isLowTime
                    ? "bg-amber-500"
                    : "bg-primary",
              )}
              style={{ width: `${timerPercent}%` }}
            />
          </div>
        </div>
      ) : isMultiQuestion ? (
        <p className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Question {currentQuestionIndex + 1} / {questions.length}
        </p>
      ) : null}

      {activeQuestion ? (
        <div className="flex flex-col gap-4">
          <p
            className={cn(
              "text-left font-semibold text-gray-800 dark:text-foreground",
              lessonLayout
                ? "text-lg leading-snug text-gray-900 dark:text-white sm:text-xl"
                : "text-base leading-snug",
            )}
          >
            {questionTitle}
          </p>

          <div className={lessonLayout ? "grid grid-cols-1 gap-3" : "space-y-2.5"}>
            {activeQuestion.options.map((option, optIndex) => {
              const optionNumber = optIndex + 1;
              const isSelected = currentSelection === optIndex;
              const isCorrectOption =
                Boolean(currentFeedback) &&
                currentFeedback?.correct_index === optIndex;
              const isIncorrectSelection =
                Boolean(currentFeedback) &&
                !currentFeedback?.is_correct &&
                isSelected;

              return (
                <button
                  key={optIndex}
                  type="button"
                  disabled={isSubmitting || isCurrentAnswered}
                  onClick={() =>
                    handleSelect(
                      currentQuestionIndex,
                      optIndex as AtomQuizOptionIndex,
                    )
                  }
                  className={cn(
                    "w-full transition-all",
                    lessonLayout
                      ? "flex min-h-[4.25rem] items-center gap-4 rounded-3xl border bg-white px-5 py-4 text-left shadow-sm dark:bg-[#242424]"
                      : isSelected
                        ? "rounded-lg border px-5 py-4 text-left border-[#00afea] bg-[#00afea]/10 dark:border-[#5AC9F8] dark:bg-[#00afea]/20"
                        : "rounded-lg border px-5 py-4 text-left border-blue-200 bg-[#eff9fc] hover:border-[#00afea]/50 dark:border-border dark:bg-muted dark:hover:border-[#00afea]",
                    lessonLayout &&
                      !isSelected &&
                      !isCorrectOption &&
                      !isIncorrectSelection &&
                      "border-transparent hover:border-breneo-blue/30",
                    lessonLayout &&
                      isSelected &&
                      !isCorrectOption &&
                      !isIncorrectSelection &&
                      "border-breneo-blue ring-2 ring-breneo-blue/20",
                    isCorrectOption &&
                      "border-green-400 bg-green-50 dark:bg-green-400/10",
                    isIncorrectSelection &&
                      "border-amber-400 bg-amber-50 dark:bg-amber-400/10",
                    isCurrentAnswered &&
                      !isSelected &&
                      !isCorrectOption &&
                      "opacity-60",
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
                            ? "bg-[#00afea] text-white dark:bg-[#5AC9F8]"
                            : "bg-white text-gray-600 dark:bg-gray-800 dark:text-gray-300",
                        isCorrectOption &&
                          "bg-green-200 text-green-800 dark:bg-green-400/20 dark:text-green-200",
                        isIncorrectSelection &&
                          "bg-amber-200 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200",
                      )}
                    >
                      {optionNumber}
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
        </div>
      ) : null}

      {/* Immediate feedback once user taps an answer */}
      {isCheckingCurrent ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-white/70 px-4 py-3 text-sm text-muted-foreground dark:bg-white/5">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{t.atoms.savingAnswer}</span>
        </div>
      ) : currentFeedback ? (
        <div
          className={cn(
            "rounded-xl border p-4 text-sm",
            currentFeedback.is_correct
              ? "border-green-300 bg-green-50 text-green-900 dark:border-green-400/30 dark:bg-green-400/10 dark:text-green-100"
              : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100",
          )}
        >
          <p className="font-semibold">
            {currentFeedback.is_correct
              ? t.atoms.correctStatus
              : t.atoms.incorrectStatus}
          </p>
          {currentFeedback.explanation ? (
            <p className="mt-1 leading-5">{currentFeedback.explanation}</p>
          ) : null}
          {!currentFeedback.is_correct && activeQuestion ? (
            <p className="mt-2 leading-5">
              <span className="font-semibold">{t.atoms.correctAnswer}: </span>
              {activeQuestion.options[currentFeedback.correct_index] ?? ""}
            </p>
          ) : null}
        </div>
      ) : checkError ? (
        <p className="text-center text-sm text-destructive">{checkError}</p>
      ) : null}

      {isTimeUp && !isCurrentAnswered ? (
        <p className="text-center text-sm font-medium text-destructive">
          Time&apos;s up! Select an answer to continue.
        </p>
      ) : null}

      {isMultiQuestion &&
      isLastQuestion &&
      !allAnswered &&
      firstUnansweredIndex >= 0 &&
      firstUnansweredIndex !== currentQuestionIndex ? (
        <button
          type="button"
          onClick={() => setCurrentQuestionIndex(firstUnansweredIndex)}
          className="text-center text-xs font-medium text-primary underline underline-offset-2"
        >
          Jump to unanswered question {firstUnansweredIndex + 1}
        </button>
      ) : null}

      {submitError ? (
        <p className="text-sm text-destructive">{submitError}</p>
      ) : null}

      {lessonLayout ? (
        <ActionFooter>{questionFooterActions}</ActionFooter>
      ) : (
        <div className="mt-2">{questionFooterActions}</div>
      )}
    </div>
  );
}
