import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lottie } from "lottie-react";
import { AlertCircle, ChevronLeft, ChevronRight, X } from "@/components/icons";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { AtomsPathMap } from "@/components/atoms/AtomsPathMap";
import { ContentRenderer } from "@/components/atoms/ContentRenderer";
import { FloatingAtomTopicCard } from "@/components/atoms/FloatingAtomTopicCard";
import {
  resolveCurrentPathAtom,
  resolveFloatingAtomActionMode,
} from "@/components/atoms/atomPathState";
import { PathComplete } from "@/components/atoms/PathComplete";
import { QuizCard } from "@/components/atoms/QuizCard";
import { StoryProgressBar } from "@/components/atoms/StoryProgressBar";
import { atomsApi, type AtomSubmitResult } from "@/api/atoms";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/contexts/LanguageContext";

export default function ProfessionQuizPathPage() {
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
  }, [activeAtom?.id]);

  const sortedContentCards = useMemo(
    () =>
      [...(activeAtom?.content_cards ?? [])].sort(
        (a, b) => a.card_index - b.card_index,
      ),
    [activeAtom],
  );
  const totalLessonSteps = sortedContentCards.length + 1;
  const isQuizStep = activeStep >= sortedContentCards.length;
  const handlePreviousStep = () =>
    setActiveStep((step) => Math.max(step - 1, 0));
  const handleNextStep = () =>
    setActiveStep((step) => Math.min(step + 1, totalLessonSteps - 1));

  const submitQuizMutation = useMutation({
    mutationFn: ({
      atomId,
      selectedOptionIndex,
    }: {
      atomId: number;
      selectedOptionIndex: 0 | 1 | 2;
    }) => atomsApi.submitAtomQuiz(atomId, selectedOptionIndex),
  });

  const handleSelectAtom = (item: { id: number }) => {
    if (!profession) return;
    navigate(`/courses/quizzes/${profession.id}/atoms/${item.id}`);
  };

  const handleCloseLesson = () => {
    navigate(profession ? `/courses/quizzes/${profession.id}` : "/courses", {
      replace: true,
    });
  };

  const handleSubmitQuiz = (selectedOptionIndex: 0 | 1 | 2) => {
    if (!activeAtom) {
      throw new Error(t.atoms.loadError);
    }

    return submitQuizMutation.mutateAsync({
      atomId: activeAtom.id,
      selectedOptionIndex,
    });
  };

  const handleQuizComplete = async (result: AtomSubmitResult) => {
    if (!profession || !activeAtom) return;

    setQuizResult(result);
    if (!result.passed) return;

    atomsApi.rememberCompletedAtom(profession.id, activeAtom);
    await queryClient.invalidateQueries({
      queryKey: ["atoms", "path", profession.id],
    });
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

  return (
    <DashboardLayout showMobileNav={!atomIdParam}>
      <main
        className={
          atomIdParam
            ? "fixed inset-0 z-[100] min-h-[100dvh] overflow-y-auto bg-[#eef3ff] text-slate-900 dark:bg-[#12141a] dark:text-white"
            : "relative isolate min-h-[calc(100dvh-6rem)] overflow-x-clip"
        }
      >
        <div
          className={
            atomIdParam
              ? "mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col p-3 sm:p-5 md:p-6"
              : showFloatingTopicCard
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
                      if (atomIdParam && isAtomError) {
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
            <section className="flex min-h-[calc(100dvh-3rem)] flex-col gap-4 sm:gap-5">
              <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.atoms.closeLesson}
                  onClick={handleCloseLesson}
                  className="bg-gray-200 p-0 text-gray-700 hover:bg-gray-300 hover:text-gray-900 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600 dark:hover:text-gray-100"
                >
                  <X className="h-4 w-4" />
                </Button>
                <StoryProgressBar
                  totalSegments={totalLessonSteps}
                  activeIndex={Math.min(activeStep, totalLessonSteps - 1)}
                  activeClassName="bg-green-500"
                  className="mx-auto w-full max-w-2xl"
                />
                <div className="flex items-center gap-1">
                  <span className="hidden whitespace-nowrap text-xs font-medium text-gray-500 dark:text-white/60 sm:inline sm:text-sm">
                    {t.atoms.lessonStepProgress
                      .replace("{current}", String(activeStep + 1))
                      .replace("{total}", String(totalLessonSteps))}
                  </span>
                </div>
              </header>
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="active-atom-title"
                className="relative flex min-h-[calc(100dvh-7rem)] flex-1 flex-col px-6 py-6 pb-40 sm:px-8 sm:py-8 sm:pb-40 md:px-8 md:py-10 md:pb-24"
              >
                {isQuizStep ? (
                  <div className="flex flex-1 flex-col justify-start pt-4">
                    <h1 id="active-atom-title" className="sr-only">
                      {activeAtom.title}
                    </h1>
                    <QuizCard
                      key={activeAtom.id}
                      lessonLayout
                      question={activeAtom.title}
                      options={[
                        activeAtom.quiz.options[0] ?? "",
                        activeAtom.quiz.options[1] ?? "",
                        activeAtom.quiz.options[2] ?? "",
                      ]}
                      result={quizResult}
                      onRetry={() => setQuizResult(null)}
                      onContinue={handleCloseLesson}
                      onSubmit={handleSubmitQuiz}
                      onComplete={(result) => void handleQuizComplete(result)}
                      className="mx-auto w-full max-w-[500px]"
                    />
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="mx-auto flex w-full max-w-[500px] flex-1 flex-col items-start justify-start py-6 text-left">
                      <h1
                        id="active-atom-title"
                        className="mb-6 text-xl font-semibold text-gray-900 dark:text-white sm:text-2xl"
                      >
                        {activeAtom.title}
                      </h1>
                      <ContentRenderer
                        card={sortedContentCards[activeStep]}
                        className="text-foreground"
                      />
                    </div>
                    <div className="fixed inset-x-0 bottom-0 z-[120] border-t border-slate-200/80 bg-[#eef3ff] dark:border-white/10 dark:bg-[#12141a]">
                      <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-8 pt-10 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] md:px-5 md:py-4 md:pb-4">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-lg"
                          disabled={activeStep === 0}
                          onClick={handlePreviousStep}
                          aria-label={t.atoms.previousStep}
                          className="border-gray-300 bg-gray-50 text-gray-900 hover:bg-gray-100 hover:text-gray-900 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 dark:hover:text-white"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </Button>
                        <Button
                          type="button"
                          variant="default"
                          fullWidth
                          onClick={handleNextStep}
                          className="min-w-0 flex-1 px-2 md:px-6"
                        >
                          {activeStep === sortedContentCards.length - 1
                            ? t.atoms.startQuiz
                            : t.atoms.continueStep}
                          <ChevronRight className="ml-1 h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </section>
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
                <aside className="relative z-20 rounded-3xl border border-border bg-card/60 p-6 sm:p-8 lg:self-start">
                  <div className="mb-4 flex flex-col items-start gap-4 md:mb-5 md:gap-3">
                    <div className="breneo-ai-chat-float h-20 w-20 shrink-0">
                      <Lottie
                        src="/lovable-uploads/breneo-ai-chat-animation.json"
                        loop
                        autoplay
                        aria-hidden="true"
                        className="h-full w-full"
                      />
                    </div>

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
