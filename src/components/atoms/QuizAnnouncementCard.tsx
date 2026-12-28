import { useEffect, useRef, useState } from "react";
import { useIsPresent, useReducedMotion } from "framer-motion";
import { Lottie, type LottieHandle } from "lottie-react";
import {
  normalizeQuizQuestions,
  type AtomQuiz,
} from "@/api/atoms";
import { Volume2 } from "@/components/icons";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

interface QuizAnnouncementCardProps {
  quiz: AtomQuiz;
  compact?: boolean;
}

export function QuizAnnouncementCard({
  quiz,
  compact = false,
}: QuizAnnouncementCardProps) {
  const { language, t: { atoms: t } } = useLanguage();
  const animation = useRef<LottieHandle>(null);
  const voice = useRef<HTMLAudioElement>(null);
  const [animationReady, setAnimationReady] = useState(false);
  const [needsManualPlay, setNeedsManualPlay] = useState(false);
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const audio = voice.current;
    if (!audio || !animationReady || !isPresent) return;

    let active = true;
    setNeedsManualPlay(false);
    void audio.play().catch((error) => {
      if (active && error.name === "NotAllowedError") setNeedsManualPlay(true);
    });

    // The story deck keeps its previous card mounted during the exit animation.
    return () => {
      active = false;
      audio.pause();
    };
  }, [animationReady, isPresent, language]);

  const count = normalizeQuizQuestions(quiz).length;
  const instruction = (count === 1 ? t.quizIntroSingle : t.quizIntroMultiple)
    .replace("{count}", String(count));

  return (
    <div
      className={cn(
        "flex flex-col items-center text-center text-white",
        compact ? "gap-2" : "my-auto gap-3 py-3 min-[375px]:gap-4",
      )}
    >
      <audio
        key={language}
        ref={voice}
        src={`/audio/quiz-intro-${language}.mp3`}
        lang={language}
        preload="auto"
        onPlaying={() => setNeedsManualPlay(false)}
      />
      <Lottie
        src="/lovable-uploads/breneo-ai-with-glasses.json"
        lottieRef={animation}
        autoplay={!reduceMotion}
        loop={false}
        subscriptions={{
          ready: () => {
            // Show the same final pose without playing when motion is reduced.
            if (reduceMotion) animation.current?.seek({ percent: 100 });
            setAnimationReady(true);
          },
          error: () => setAnimationReady(true),
        }}
        aria-hidden="true"
        className={cn(
          "shrink-0",
          compact ? "size-28 md:size-36" : "size-[clamp(7rem,45dvh_-_7rem,16rem)]",
        )}
      />
      <h2
        className={cn(
          "text-balance font-bold tracking-tight leading-tight",
          compact
            ? "text-base"
            : "text-lg min-[375px]:text-xl sm:text-2xl",
        )}
      >
        {t.quizEncouragement}
      </h2>
      <p
        className={cn(
          "text-balance font-medium text-white/95",
          compact ? "text-base" : "text-base min-[375px]:text-lg sm:text-xl",
        )}
      >
        {count ? instruction : t.quizAnnouncement}
      </p>
      {needsManualPlay && (
        <button
          type="button"
          className="inline-flex items-center gap-2 text-sm font-medium text-cyan-100 hover:underline"
          onClick={() => void voice.current?.play().catch(() => setNeedsManualPlay(true))}
        >
          <Volume2 aria-hidden="true" className="h-4 w-4" />
          {t.playQuizIntro}
        </button>
      )}
    </div>
  );
}
