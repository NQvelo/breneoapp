import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { GlassCloseButton } from "@/components/ui/glass-close-button";
import {
  normalizeQuizQuestions,
  type AtomCheckQuestionResult,
  type AtomLesson,
  type AtomQuiz,
  type AtomQuizOptionIndex,
  type AtomSubmitResult,
  type ContentCard,
} from "@/api/atoms";
import { useTranslation } from "@/contexts/LanguageContext";
import { StoryCard } from "./StoryCard";
import { LessonCoverCard } from "./LessonCoverCard";
import { QuizAnnouncementCard } from "./QuizAnnouncementCard";
import { QuizCard } from "./QuizCard";
import { TinderCardDeck, type DeckSlide } from "./TinderCardDeck";
import { SlidePreview } from "./SlidePreview";
import { StoryProgressBar } from "./StoryProgressBar";
import { cn } from "@/lib/utils";

const EMPTY_LESSONS: AtomLesson[] = [];

interface StoryContainerProps {
  cards: ContentCard[];
  lessons?: AtomLesson[];
  quiz: AtomQuiz;
  atomTitle: string;
  lessonTitle: string;
  onSubmit: (selectedIndexes: AtomQuizOptionIndex[]) => Promise<AtomSubmitResult>;
  onCheckQuestion?: (
    questionIndex: number,
    selectedOptionIndex: AtomQuizOptionIndex,
  ) => Promise<AtomCheckQuestionResult>;
  onComplete: (result: AtomSubmitResult) => void;
  onClose?: () => void;
  className?: string;
}

export function StoryContainer({
  cards,
  lessons = EMPTY_LESSONS,
  quiz,
  atomTitle,
  lessonTitle,
  onSubmit,
  onCheckQuestion,
  onComplete,
  onClose,
  className,
}: StoryContainerProps) {
  const t = useTranslation();
  const [direction, setDirection] = useState(1);

  const sortedCards = useMemo(() => {
    const topLevel = [...cards].sort((a, b) => a.card_index - b.card_index);
    const lessonCards = lessons.flatMap((lesson) =>
      [...(lesson.content_cards ?? [])].sort(
        (a, b) => a.card_index - b.card_index,
      ),
    );
    return [...topLevel, ...lessonCards];
  }, [cards, lessons]);

  const quizPreviewQuestion = useMemo(() => {
    const normalized = normalizeQuizQuestions(quiz);
    return (
      normalized[0]?.question || atomTitle || t.atoms.quizDefaultQuestion
    );
  }, [quiz, atomTitle, t.atoms.quizDefaultQuestion]);

  const coverIndex = 0;
  const contentStartIndex = 1;
  const announcementIndex = contentStartIndex + sortedCards.length;
  const totalLessonSteps = announcementIndex + 1;
  const quizIndex = totalLessonSteps;

  const [activeIndex, setActiveIndex] = useState(0);
  const [quizAnswered, setQuizAnswered] = useState(false);

  const isCoverSlide = activeIndex === coverIndex;
  const isContentSlide =
    activeIndex >= contentStartIndex && activeIndex < announcementIndex;
  const isQuizSlide = activeIndex === quizIndex;

  const canGoBack = activeIndex > coverIndex && !quizAnswered && !isQuizSlide;
  const canGoForward = !quizAnswered && !isQuizSlide && activeIndex < quizIndex;

  useEffect(() => {
    setActiveIndex(0);
    setQuizAnswered(false);
    setDirection(1);
  }, [cards, lessons, quiz, atomTitle, lessonTitle]);

  const goNext = useCallback(() => {
    if (quizAnswered || isQuizSlide || activeIndex >= quizIndex) return;
    setDirection(1);
    setActiveIndex((prev) => Math.min(prev + 1, quizIndex));
  }, [quizAnswered, isQuizSlide, activeIndex, quizIndex]);

  const goPrev = useCallback(() => {
    if (quizAnswered || isQuizSlide || activeIndex <= coverIndex) return;
    setDirection(-1);
    setActiveIndex((prev) => Math.max(prev - 1, coverIndex));
  }, [quizAnswered, isQuizSlide, activeIndex, coverIndex]);

  const goToQuiz = useCallback(() => {
    if (quizAnswered) return;
    setDirection(1);
    setActiveIndex(quizIndex);
  }, [quizAnswered, quizIndex]);

  const allowsTapNavigation =
    (isCoverSlide || isContentSlide) && !quizAnswered && !isQuizSlide;

  const handleScreenTap = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!allowsTapNavigation) return;

    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, [data-no-tap-nav]")) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const isRightTap = event.clientX - rect.left > rect.width / 2;

    if (isRightTap && canGoForward) {
      goNext();
    } else if (!isRightTap && canGoBack) {
      goPrev();
    }
  };

  const handleQuizComplete = useCallback(
    (result: AtomSubmitResult) => {
      onComplete(result);
    },
    [onComplete],
  );

  const handleQuizAnswered = useCallback(() => {
    setQuizAnswered(true);
  }, []);

  const handleQuizRetry = useCallback(() => {
    setQuizAnswered(false);
  }, []);

  const slides = useMemo((): DeckSlide[] => {
    const items: DeckSlide[] = [
      {
        key: "cover",
        content: <LessonCoverCard title={atomTitle} />,
      },
    ];

    sortedCards.forEach((card, index) => {
      items.push({
        key: `card-${index}-${card.card_index}`,
        content: <StoryCard card={card} />,
      });
    });

    items.push({
      key: "announcement",
      className: "atom-quiz-intro",
      content: (
        <div data-no-tap-nav className="max-h-[68dvh] space-y-5 overflow-y-auto">
          <QuizAnnouncementCard quiz={quiz} compact />
          <Button
            className="w-full bg-cyan-300 text-cyan-950 hover:bg-cyan-200 dark:bg-cyan-300 dark:hover:bg-cyan-200"
            onClick={goToQuiz}
          >
            {t.atoms.startQuiz}
          </Button>
        </div>
      ),
    });

    items.push({
      key: "quiz",
      content: (
        <div
          data-no-tap-nav
          className="max-h-[68vh] overflow-y-auto pr-1 scrollbar-hide"
        >
          <QuizCard
            quiz={quiz}
            fallbackQuestion={atomTitle}
            onSubmit={onSubmit}
            onCheckQuestion={onCheckQuestion}
            onComplete={handleQuizComplete}
            onAnswered={handleQuizAnswered}
            onRetry={handleQuizRetry}
            onContinue={onClose}
          />
        </div>
      ),
    });

    return items;
  }, [
    atomTitle,
    sortedCards,
    t.atoms.startQuiz,
    quiz,
    onSubmit,
    onCheckQuestion,
    onClose,
    goToQuiz,
    handleQuizComplete,
    handleQuizAnswered,
    handleQuizRetry,
  ]);

  const previewSlides = useMemo((): DeckSlide[] => {
    return slides.map((slide, index) => ({
      key: slide.key,
      content: (
        <SlidePreview
          slideIndex={index}
          contentCards={sortedCards}
          contentStartIndex={contentStartIndex}
          announcementIndex={announcementIndex}
          quizIndex={quizIndex}
          quizQuestion={quizPreviewQuestion}
          announcementMessage={t.atoms.quizAnnouncement}
          atomTitle={atomTitle}
        />
      ),
    }));
  }, [
    slides,
    sortedCards,
    contentStartIndex,
    announcementIndex,
    quizIndex,
    quizPreviewQuestion,
    atomTitle,
    t.atoms.quizAnnouncement,
  ]);

  const tapHint = isCoverSlide
    ? t.atoms.tapToBegin
    : isContentSlide
      ? t.atoms.tapForNextCard
      : null;

  return (
    <div className={cn("flex h-full w-full flex-col", className)}>
      <header className="relative shrink-0 space-y-3 px-5 py-5 pr-16 md:px-6 md:py-6 md:pr-20">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-lg font-semibold text-foreground md:text-xl">
            {lessonTitle}
          </p>
          {!isQuizSlide && (
            <span className="shrink-0 text-xs font-semibold text-muted-foreground">
              {t.atoms.lessonStepProgress
                .replace("{current}", String(activeIndex + 1))
                .replace("{total}", String(totalLessonSteps))}
            </span>
          )}
        </div>
        {!isQuizSlide && (
          <StoryProgressBar
            totalSegments={totalLessonSteps}
            activeIndex={activeIndex}
          />
        )}
        {onClose ? (
          <GlassCloseButton
            onClick={onClose}
            className="absolute right-5 top-5 md:right-6 md:top-6"
          />
        ) : null}
      </header>

      <div
        className={cn(
          "relative flex flex-1 flex-col items-center justify-center px-4",
          allowsTapNavigation && "cursor-pointer",
        )}
        onClick={handleScreenTap}
        role="presentation"
      >
        <TinderCardDeck
          slides={slides}
          previewSlides={previewSlides}
          activeIndex={activeIndex}
          direction={direction}
        />

        {tapHint && !quizAnswered ? (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            {tapHint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
