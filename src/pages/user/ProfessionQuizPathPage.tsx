import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ChevronLeft, ChevronRight, Clock } from "@/components/icons";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { BreneoLogo } from "@/components/common/BreneoLogo";
import { AtomsPathMap } from "@/components/atoms/AtomsPathMap";
import {
  ContentRenderer,
  splitCardHeading,
} from "@/components/atoms/ContentRenderer";
import { FloatingAtomTopicCard } from "@/components/atoms/FloatingAtomTopicCard";
import {
  resolveCurrentPathAtom,
  resolveFloatingAtomActionMode,
} from "@/components/atoms/atomPathState";
import { QuizAnnouncementCard } from "@/components/atoms/QuizAnnouncementCard";
import { PathComplete } from "@/components/atoms/PathComplete";
import {
  QuizCard,
  formatQuizTimer,
  type QuizTimerState,
} from "@/components/atoms/QuizCard";
import { atomsApi, type AtomQuiz, type AtomQuizOptionIndex, type AtomSubmitResult, type ContentCard } from "@/api/atoms";
import { COMPLETED_ATOMS_QUERY_KEY } from "@/hooks/useCompletedAtoms";
import { useAuth } from "@/contexts/AuthContext";
import { recordAtomQuizXp } from "@/lib/atomQuizXp";
import { Button } from "@/components/ui/button";
import { GlassCloseButton } from "@/components/ui/glass-close-button";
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
import { useMobile } from "@/hooks/use-mobile";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

export default function ProfessionQuizPathPage() {
  const { user } = useAuth();
  const isMobile = useMobile();
  const { professionId: professionIdParam, atomId: atomIdParam } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const t = useTranslation();
  const professionId = Number(professionIdParam);
  const atomId = Number(atomIdParam);
  const isValidProfessionId =
    Number.isInteger(professionId) && professionId > 0;
  const isValidAtomId =
    atomIdParam === undefined || (Number.isInteger(atomId) && atomId > 0);
  const [activeStep, setActiveStep] = useState(0);
  const [quizResult, setQuizResult] = useState<AtomSubmitResult | null>(null);
  const [quizTimer, setQuizTimer] = useState<QuizTimerState | null>(null);
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false);

  const {
    data: professions = [],
    isLoading: isLoadingProfessions,
    isError: isProfessionError,
  } = useQuery({
    queryKey: ["atoms", "professions"],
    queryFn: () => atomsApi.listProfessions(),
    enabled: isValidProfessionId,
  });

  const profession = professions.find((item) => item.id === professionId);

  const {
    data: path,
    isLoading: isLoadingPath,
    isError: isPathError,
    refetch: refetchPath,
  } = useQuery({
    queryKey: ["atoms", "path", professionId],
    queryFn: () => atomsApi.getProfessionAtomPath(professionId),
    enabled: isValidProfessionId && !!profession,
    retry: 1,
  });

  const atomPathItem = path?.atoms.find((item) => item.id === atomId);
  const currentPathAtom = useMemo(() => resolveCurrentPathAtom(path), [path]);
  const showFloatingTopicCard =
    !!path && !!profession && !atomIdParam && !!currentPathAtom;
  const floatingActionLabel =
    resolveFloatingAtomActionMode(path) === "continue"
      ? t.atoms.continueStep
      : t.atoms.statusAvailable;
  const progressPercent = path?.total_count
    ? Math.min(100, Math.round((path.completed_count / path.total_count) * 100))
    : 0;
  const isAtomPlayable =
    atomIdParam !== undefined &&
    (atomPathItem?.status === "available" ||
      atomPathItem?.status === "completed");
  const {
    data: activeAtom,
    isLoading: isLoadingAtom,
    isError: isAtomError,
    refetch: refetchAtom,
  } = useQuery({
    queryKey: ["atoms", "lesson", professionId, atomId],
    queryFn: () => atomsApi.loadPlayableAtom(professionId, atomId),
    enabled: !!profession && !!path && isAtomPlayable,
  });

  useEffect(() => {
    setActiveStep(0);
    setQuizResult(null);
    setQuizTimer(null);
    setIsCloseConfirmOpen(false);
  }, [activeAtom?.id]);

  const contentSteps = useMemo(() => {
    const steps: { card: ContentCard; lessonTitle?: string }[] = [
      ...(activeAtom?.content_cards ?? []),
    ]
      .sort((a, b) => a.card_index - b.card_index)
      .map((card) => ({ card }));

    (activeAtom?.lessons ?? []).forEach((lesson) => {
      [...(lesson.content_cards ?? [])]
        .sort((a, b) => a.card_index - b.card_index)
        .forEach((card) => {
          steps.push({
            card,
            lessonTitle: lesson.title || undefined,
          });
        });
    });

    return steps;
  }, [activeAtom]);
  const quizIntroStep = contentSteps.length;
  const totalLessonSteps = quizIntroStep + 2;
  const isQuizIntro = activeStep === quizIntroStep;
  const isQuizStep = activeStep > quizIntroStep;
  const activeContentStep = contentSteps[activeStep];
  const handlePreviousStep = () =>
    setActiveStep((step) => Math.max(step - 1, 0));
  const handleNextStep = () =>
    setActiveStep((step) => Math.min(step + 1, totalLessonSteps - 1));

  const submitQuizMutation = useMutation({
    mutationFn: ({
      atomId,
      quiz,
      selectedIndexes,
    }: {
      atomId: number;
      quiz: AtomQuiz;
      selectedIndexes: AtomQuizOptionIndex[];
    }) => atomsApi.submitAtomQuiz(atomId, quiz, selectedIndexes),
  });

  const handleSelectAtom = (item: { id: number }) => {
    if (!profession) return;
    navigate(`/courses/quizzes/${profession.id}/atoms/${item.id}`);
  };

  const handleCloseLesson = () => {
    setIsCloseConfirmOpen(false);
    navigate(profession ? `/courses/quizzes/${profession.id}` : "/courses", {
      replace: true,
    });
  };

  const handleCheckQuestion = (
    questionIndex: number,
    selectedOptionIndex: AtomQuizOptionIndex,
  ) => {
    if (!activeAtom) {
      throw new Error(t.atoms.loadError);
    }

    return atomsApi.checkAtomQuestion(
      activeAtom.id,
      questionIndex,
      selectedOptionIndex,
    );
  };

  const handleSubmitQuiz = (selectedIndexes: AtomQuizOptionIndex[]) => {
    if (!activeAtom) {
      throw new Error(t.atoms.loadError);
    }

    return submitQuizMutation.mutateAsync({
      atomId: activeAtom.id,
      quiz: activeAtom.quiz,
      selectedIndexes,
    });
  };

  const handleQuizComplete = async (result: AtomSubmitResult) => {
    if (!profession || !activeAtom) return;

    setQuizResult(result);
    if (result.passed || result.is_completed) {
      atomsApi.rememberCompletedAtom(profession.id, activeAtom);
    }
    if (result.passed && result.score_percentage >= 80) {
      const earnedXp =
        typeof result.correct_count === "number"
          ? result.correct_count
          : Array.isArray(result.results)
            ? result.results.filter((item) => item.is_correct).length
            : result.is_correct
              ? 1
              : 0;
      recordAtomQuizXp(user?.id, activeAtom.id, earnedXp);
    }

    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["atoms", "path", profession.id],
      }),
      queryClient.invalidateQueries({
        queryKey: COMPLETED_ATOMS_QUERY_KEY,
      }),
    ]);
    await refetchPath();
  };

  const isLoading =
    isValidProfessionId &&
    (isLoadingProfessions ||
      (!!profession && (isLoadingPath || (isAtomPlayable && isLoadingAtom))));
  const hasError =
    !isValidProfessionId ||
    !isValidAtomId ||
    isProfessionError ||
    (!isLoadingProfessions && !profession) ||
    (!!profession && isPathError) ||
    (!!atomIdParam && !!path && !isAtomPlayable) ||
    isAtomError;

  const showQuizIntro = isQuizIntro && !!activeAtom && !isLoading && !hasError;
  const lessonView = atomIdParam ? (
    <div
      className={cn(
        "fixed inset-0 z-[45] flex h-[100dvh] w-full flex-col",
        showQuizIntro
          ? "atom-quiz-intro text-white"
          : "bg-[#eef3ff] text-slate-900 dark:bg-[#12141a] dark:text-white",
      )}
    >
      <header className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-4 md:grid-cols-3 md:gap-4 md:px-8 md:py-6">
        <div className={cn("flex items-center justify-start", showQuizIntro && "brightness-0 invert")}>
          <img
            src="/lovable-uploads/breneo-only-logo.png"
            alt="Breneo Logo"
            className="h-7 w-7 object-contain md:hidden"
          />
          <BreneoLogo className="hidden h-6 md:block" />
        </div>

        <div className="flex items-center justify-center">
          {profession && activeAtom ? (
            isQuizStep && !quizResult && quizTimer ? (
              <div
                className="flex w-full max-w-full items-center gap-2 md:max-w-[520px] md:gap-2.5"
                role="timer"
                aria-live="off"
                aria-label={`${quizTimer.timeLeft} seconds remaining`}
              >
                <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white dark:bg-white/15 md:h-3">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-1000 ease-linear",
                      quizTimer.timeLeft === 0
                        ? "bg-destructive"
                        : quizTimer.timeLeft <= 10
                          ? "bg-amber-500"
                          : "bg-[#01bfff]",
                    )}
                    style={{
                      width: `${Math.round((quizTimer.timeLeft / quizTimer.totalSeconds) * 100)}%`,
                    }}
                  />
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums",
                    quizTimer.timeLeft === 0
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : quizTimer.timeLeft <= 10
                        ? "border-amber-400/50 bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"
                        : "border-slate-200/80 bg-white/80 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-white",
                  )}
                >
                  <Clock className="h-3 w-3" />
                  {formatQuizTimer(quizTimer.timeLeft)}
                </span>
              </div>
            ) : (
              <div
                className="w-full max-w-full md:max-w-[600px]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={totalLessonSteps}
                aria-valuenow={Math.min(activeStep + 1, totalLessonSteps)}
                aria-label={t.atoms.lessonStepProgress
                  .replace("{current}", String(activeStep + 1))
                  .replace("{total}", String(totalLessonSteps))}
              >
                <div className="flex items-center justify-center gap-1.5 md:gap-2">
                  {Array.from({ length: totalLessonSteps }).map((_, index) => {
                    const isCompleted =
                      index < activeStep ||
                      (index === totalLessonSteps - 1 && !!quizResult?.passed);
                    const isActive = !isCompleted && index === activeStep;
                    return (
                      <div
                        key={index}
                        className={cn(
                          "h-2 min-w-[4px] flex-1 rounded-full transition-all duration-500 md:h-3",
                          isCompleted
                            ? "bg-green-500 dark:bg-green-600"
                            : isActive
                              ? "bg-[#01bfff]"
                              : showQuizIntro ? "bg-white/25" : "bg-white dark:bg-white/15",
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            )
          ) : null}
        </div>

        <div className="flex items-center justify-end">
          <GlassCloseButton
            onClick={() => setIsCloseConfirmOpen(true)}
            aria-label={t.atoms.closeLesson}
            title={t.atoms.closeLesson}
          />
        </div>
      </header>

      <div
        key={activeStep}
        className={cn(
          "w-full flex-1 overflow-y-auto px-5 pt-6",
          isQuizIntro ? "pb-24" : "pb-36",
        )}
      >
        <div className="mx-auto flex h-full min-h-full w-full max-w-xl flex-col justify-start">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="h-72 w-full rounded-2xl" />
            </div>
          ) : hasError ? (
            <Card>
              <CardContent className="flex items-start gap-3 py-8">
                <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />
                <div>
                  <h1 className="font-semibold text-foreground">
                    {t.atoms.errorTitle}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {profession
                      ? t.atoms.loadError
                      : t.atoms.professionNotFound}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={() => {
                      if (isAtomError) {
                        void refetchAtom();
                      } else if (profession) {
                        void refetchPath();
                      } else {
                        void queryClient.invalidateQueries({
                          queryKey: ["atoms", "professions"],
                        });
                      }
                    }}
                  >
                    {t.atoms.tryAgain}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : profession && activeAtom ? (
            isQuizStep ? (
              <div className="flex flex-1 flex-col justify-start pt-4">
                <h1 id="active-atom-title" className="sr-only">
                  {activeAtom.title}
                </h1>
                <QuizCard
                  key={activeAtom.id}
                  lessonLayout
                  quiz={activeAtom.quiz}
                  fallbackQuestion={activeAtom.title}
                  result={quizResult}
                  onTimerChange={setQuizTimer}
                  onTimeUp={handleCloseLesson}
                  onRetry={() => setQuizResult(null)}
                  onContinue={handleCloseLesson}
                  onSubmit={handleSubmitQuiz}
                  onCheckQuestion={handleCheckQuestion}
                  onComplete={handleQuizComplete}
                  className="mx-auto w-full max-w-[500px]"
                />
              </div>
            ) : isQuizIntro ? (
              <QuizAnnouncementCard quiz={activeAtom.quiz} />
            ) : activeContentStep ? (() => {
              const { title: cardTitle, bodyCard } = splitCardHeading(
                activeContentStep.card,
              );
              const displayTitle =
                cardTitle ?? activeContentStep.lessonTitle ?? activeAtom.title;
              const showLessonLabel =
                Boolean(activeContentStep.lessonTitle) &&
                activeContentStep.lessonTitle !== displayTitle;

              return (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="mx-auto flex w-full max-w-[500px] flex-1 flex-col items-start justify-start py-6 text-left">
                    <h1
                      id="active-atom-title"
                      className="mb-2 text-xl font-semibold text-gray-900 dark:text-white sm:text-2xl"
                    >
                      {displayTitle}
                    </h1>
                    {showLessonLabel ? (
                      <p className="mb-4 text-sm font-medium text-muted-foreground">
                        {activeContentStep.lessonTitle}
                      </p>
                    ) : (
                      <div className="mb-4" />
                    )}
                    <ContentRenderer
                      card={bodyCard}
                      className="text-foreground"
                    />
                  </div>
                </div>
              );
            })() : null
          ) : null}
          {!isLoading && !hasError && profession && activeAtom && !isQuizStep && (
            <div
              className={cn(
                "fixed inset-x-0 bottom-0 z-40",
                isQuizIntro
                  ? "bg-gradient-to-t from-[#052438]/80 to-transparent"
                  : "border-t border-slate-200/80 bg-[#eef3ff] dark:border-white/10 dark:bg-[#12141a]",
              )}
            >
              <div className="atom-action-footer-inner mx-auto flex w-full max-w-xl items-center gap-3 px-4 pt-3 md:px-5 md:py-4 md:pb-4">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  disabled={activeStep === 0}
                  onClick={handlePreviousStep}
                  aria-label={t.atoms.previousStep}
                  className={isQuizIntro
                    ? "border-white/30 bg-white/10 text-white hover:bg-white/20 dark:text-white"
                    : "border-gray-300 bg-gray-50 text-gray-900 hover:bg-gray-100 hover:text-gray-900 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 dark:hover:text-white"}
                >
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <Button
                  type="button"
                  variant="default"
                  fullWidth
                  onClick={handleNextStep}
                  className={cn(
                    "min-w-0 flex-1 px-2 md:px-6",
                    isQuizIntro && "bg-cyan-300 text-cyan-950 hover:bg-cyan-200 dark:bg-cyan-300 dark:hover:bg-cyan-200",
                  )}
                >
                  {isQuizIntro ? t.atoms.startQuiz : t.atoms.continueStep}
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  const closeConfirmModal = isMobile ? (
    <Drawer open={isCloseConfirmOpen} onOpenChange={setIsCloseConfirmOpen}>
      <DrawerContent className="z-[100] border-none bg-white dark:bg-background">
        <DrawerHeader className="items-start pb-0">
          <div className="space-y-3">
            <DrawerTitle>{t.atoms.closeConfirmTitle}</DrawerTitle>
            <DrawerDescription>
              {t.atoms.closeConfirmDescription}
            </DrawerDescription>
          </div>
        </DrawerHeader>
        <DrawerFooter className="flex-col gap-2 pt-10">
          <Button
            type="button"
            className="w-full bg-red-500 text-white hover:bg-red-600 dark:bg-red-600 dark:text-white dark:hover:bg-red-700"
            onClick={handleCloseLesson}
          >
            {t.atoms.closeConfirmLeave}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full bg-transparent text-foreground hover:bg-transparent"
            onClick={() => setIsCloseConfirmOpen(false)}
          >
            {t.atoms.closeConfirmStay}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={isCloseConfirmOpen} onOpenChange={setIsCloseConfirmOpen}>
      <DialogContent className="z-[100] max-w-sm gap-0 !duration-0 data-[state=open]:animate-none data-[state=closed]:animate-none">
        <DialogHeader className="space-y-3">
          <DialogTitle>{t.atoms.closeConfirmTitle}</DialogTitle>
          <DialogDescription>
            {t.atoms.closeConfirmDescription}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex flex-row gap-2 pt-10 sm:space-x-0">
          <Button
            type="button"
            variant="ghost"
            className="flex-1"
            onClick={() => setIsCloseConfirmOpen(false)}
          >
            {t.atoms.closeConfirmStay}
          </Button>
          <Button
            type="button"
            className="flex-1 bg-red-500 text-white hover:bg-red-600 dark:bg-red-600 dark:text-white dark:hover:bg-red-700"
            onClick={handleCloseLesson}
          >
            {t.atoms.closeConfirmLeave}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return (
    <DashboardLayout showMobileNav={!atomIdParam}>
      {lessonView && typeof document !== "undefined"
        ? createPortal(lessonView, document.body)
        : null}
      {closeConfirmModal}
      <main className="relative isolate min-h-[calc(100dvh-6rem)] overflow-x-clip">
        <div
          aria-hidden="true"
          className="atom-mobile-ambient-gradient pointer-events-none fixed inset-0 z-0 lg:hidden"
        />
        <div
          className={
            showFloatingTopicCard
              ? "relative z-10 mx-auto w-full min-w-0 max-w-7xl space-y-6 px-2 py-5 pb-[calc(11rem+env(safe-area-inset-bottom,0px))] sm:px-6 lg:px-8 md:p-6 md:pb-48 lg:pb-0"
              : "relative z-10 mx-auto w-full min-w-0 max-w-7xl space-y-6 px-2 py-5 sm:px-6 lg:px-8 md:p-6"
          }
        >
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="h-72 w-full rounded-2xl" />
            </div>
          ) : hasError ? (
            <Card>
              <CardContent className="flex items-start gap-3 py-8">
                <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />
                <div>
                  <h1 className="font-semibold text-foreground">
                    {t.atoms.errorTitle}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {profession
                      ? t.atoms.loadError
                      : t.atoms.professionNotFound}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={() => {
                      if (profession) {
                        void refetchPath();
                      } else {
                        void queryClient.invalidateQueries({
                          queryKey: ["atoms", "professions"],
                        });
                      }
                    }}
                  >
                    {t.atoms.tryAgain}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : path && profession ? (
            path.atoms.length === 0 ? (
              <NoAtomsCard
                title={t.atoms.noAtomsTitle}
                description={t.atoms.noAtoms}
                buttonLabel={t.atoms.backToGrowth}
                onBack={() => navigate("/courses")}
              />
            ) : path.completed_count >= path.total_count ? (
              <PathComplete
                professionTitle={profession.title}
                onRestart={() => navigate("/courses")}
              />
            ) : (
              <section className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.1fr)] lg:items-stretch lg:gap-12">
                <aside className="relative z-20 rounded-3xl border border-border bg-card/60 p-6 sm:p-8 lg:sticky lg:top-6 lg:self-start">
                  <div className="mb-4 flex flex-col items-start gap-4 md:mb-5 md:gap-3">
                    <div className="min-w-0 w-full">
                      <h1 className="text-2xl font-bold leading-tight text-foreground sm:text-3xl">
                        {profession.title}
                      </h1>

                      {profession.description ? (
                        <p className="mt-3 text-sm leading-6 text-muted-foreground">
                          {profession.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-6 flex items-center gap-2 text-sm text-foreground">
                    <span className="text-xl font-bold">
                      {path.total_count}
                    </span>
                    <span>{t.atoms.exerciseCount}</span>
                  </div>
                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-muted-foreground">
                        {t.atoms.userProgress}
                      </span>
                      <span className="font-semibold text-foreground">
                        {progressPercent}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={t.atoms.userProgress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progressPercent}
                      className="h-2.5 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full rounded-full bg-primary transition-[width]"
                        style={{
                          width: `${progressPercent}%`,
                        }}
                      />
                    </div>
                  </div>
                </aside>
                <div className="relative flex flex-col lg:min-h-[calc(100dvh-7.5rem)]">
                  <AtomsPathMap
                    atoms={path.atoms}
                    statusLabels={{
                      completed: t.atoms.statusCompleted,
                      available: t.atoms.statusAvailable,
                      locked: t.atoms.statusLocked,
                    }}
                    onSelectAtom={handleSelectAtom}
                    className="mx-0 h-auto max-w-none overflow-visible py-2 lg:pb-6"
                  />
                  {showFloatingTopicCard && currentPathAtom ? (
                    <FloatingAtomTopicCard
                      atom={currentPathAtom}
                      actionLabel={floatingActionLabel}
                      onAction={handleSelectAtom}
                      regionLabel={profession?.title}
                    />
                  ) : null}
                </div>
              </section>
            )
          ) : !isLoading && !hasError ? (
            profession && path === null ? (
              <NoAtomsCard
                title={t.atoms.noAtomsTitle}
                description={t.atoms.noAtoms}
                buttonLabel={t.atoms.backToGrowth}
                onBack={() => navigate("/courses")}
              />
            ) : (
              <Card>
                <CardContent className="py-10 text-center text-muted-foreground">
                  {t.atoms.loadError}
                </CardContent>
              </Card>
            )
          ) : null}
        </div>
      </main>
    </DashboardLayout>
  );
}

function NoAtomsCard({
  title,
  description,
  buttonLabel,
  onBack,
}: {
  title: string;
  description: string;
  buttonLabel: string;
  onBack: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center px-6 py-12 text-center">
        <img
          src="/lovable-uploads/3dicons-zoom-dynamic-color.png"
          alt=""
          className="mb-5 h-28 w-28 object-contain"
        />
        <h2 className="mb-2 text-2xl font-bold text-foreground">{title}</h2>
        <p className="mb-6 max-w-md text-muted-foreground">{description}</p>
        <Button variant="default" onClick={onBack} className="min-w-[216px]">
          {buttonLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
