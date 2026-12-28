import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "@/components/icons";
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
import { QuizResultPage } from "./QuizResultPage";
import { QuizHearts, QuizProgress, type QuizStatusProps } from "./QuizStatus";
import { getQuizAttempt } from "./quizAttempt";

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
  onStatusChange?: (state: QuizStatusProps | null) => void;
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
  onStatusChange,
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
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

  const { feedback, hearts } = useMemo(
    () => getQuizAttempt(questions, selectedIndexes, checkedResults),
    [questions, selectedIndexes, checkedResults],
  );
  const currentFeedback = feedback[currentQuestionIndex];
  const outOfHearts = hearts === 0;
  const awaitingCheck = isCheckingCurrent || !!checkError;

  const resetAttempt = useCallback(() => {
    setCurrentQuestionIndex(0);
    setSelectedIndexes(questions.map(() => null));
    setIsSubmitting(false);
    setSubmitError(null);
    setLocalResult(null);
    setCheckedResults({});
    setCheckingQuestionIndex(null);
    setCheckError(null);
    setIsSavingOnDone(false);
    setHasSavedToBackend(false);
    quizStartRef.current = Date.now();
    setElapsedSeconds(0);
  }, [questions]);

  useEffect(resetAttempt, [resetAttempt]);

  const status = useMemo<QuizStatusProps | null>(() => {
    if (activeResult || outOfHearts || !feedback.length) return null;
    return { hearts, questionIndex: currentQuestionIndex, feedback };
  }, [hearts, currentQuestionIndex, feedback, activeResult, outOfHearts]);

  useEffect(() => {
    onStatusChange?.(status);
  }, [onStatusChange, status]);

  useEffect(() => {
    if (!onStatusChange) return;
    return () => {
      onStatusChange(null);
    };
  }, [onStatusChange]);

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
          getApiErrorMessage(error, t.atoms.quizSaveError),
        );
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, onSubmit, onAnswered, onComplete, t.atoms.quizSaveError],
  );

  const buildPreviewResultFromChecks = useCallback((): AtomSubmitResult | null => {
    if (questions.length === 0) return null;

    const results = feedback.filter((item) => item !== null);
    if (results.length !== questions.length) return null;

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
  }, [questions, checkedResults, feedback]);

  const handleSubmit = useCallback(async () => {
    if (!allAnswered || isSubmitting || awaitingCheck || outOfHearts) return;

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
    awaitingCheck,
    outOfHearts,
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
      setSubmitError(getApiErrorMessage(error, t.atoms.quizSaveError));
    } finally {
      setIsSavingOnDone(false);
    }
  }, [
    isSavingOnDone,
    t.atoms.quizSaveError,
    hasSavedToBackend,
    allAnswered,
    onContinue,
    onSubmit,
    selectedIndexes,
    onComplete,
  ]);

  const checkAnswer = async (questionIndex: number, optionIndex: AtomQuizOptionIndex) => {
    if (!onCheckQuestion) return;
    setCheckError(null);
    setCheckingQuestionIndex(questionIndex);
    try {
      const checked = await onCheckQuestion(questionIndex, optionIndex);
      setCheckedResults((prev) => ({ ...prev, [questionIndex]: checked }));
    } catch (error) {
      setCheckError(getApiErrorMessage(error, t.atoms.quizCheckError));
    } finally {
      setCheckingQuestionIndex(null);
    }
  };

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
      void checkAnswer(questionIndex, optionIndex);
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
    resetAttempt();
    onRetry?.();
  };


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

  const questionFooterActions = isMultiQuestion ? (
    <div className="flex w-full items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        disabled={currentQuestionIndex === 0 || isSubmitting || awaitingCheck}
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
          disabled={!allAnswered || isSubmitting || awaitingCheck}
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
          disabled={!isCurrentAnswered || isSubmitting || awaitingCheck}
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
      disabled={!allAnswered || isSubmitting || awaitingCheck}
      onClick={handleSubmit}
      className={lessonLayout ? "md:flex-1" : undefined}
    >
      {submitButtonContent}
    </Button>
  );

  if (outOfHearts || activeResult) {
    return (
      <QuizResultPage
        result={outOfHearts ? null : activeResult}
        elapsedSeconds={elapsedSeconds}
        isSaving={isSavingOnDone}
        error={submitError}
        onContinue={outOfHearts ? onContinue : handleDone}
        onRetry={handleRetry}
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
      {!onStatusChange && status && (
        <div className="flex w-full items-center gap-3">
          <QuizHearts hearts={status.hearts} />
          <QuizProgress {...status} />
        </div>
      )}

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
        <div className="text-center text-sm">
          <p role="alert" className="text-destructive">{checkError}</p>
          <Button
            type="button"
            variant="link"
            onClick={() => currentSelection !== null && void checkAnswer(currentQuestionIndex, currentSelection)}
          >
            {t.atoms.tryAgain}
          </Button>
        </div>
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
