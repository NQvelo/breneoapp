import { useTranslation } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

export interface QuizStatusProps {
  questionIndex: number;
  feedback: readonly ({ is_correct: boolean } | null)[];
  hearts: number;
}

export function QuizHearts({ hearts }: Pick<QuizStatusProps, "hearts">) {
  const { atoms: t } = useTranslation();
  return (
    <span role="status" className="inline-flex shrink-0 items-center gap-1 text-lg font-bold tabular-nums text-rose-500 sm:text-xl">
      <span className="sr-only">{t.heartsLeft.replace("{count}", String(hearts))}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 sm:size-6">
        <path fill="currentColor" d="M12 22C9 19.5 1 14 1 8.2 1 2 8.4.1 12 5 15.6.1 23 2 23 8.2 23 14 15 19.5 12 22Z" />
        <path d="M4.5 8.3Q4.7 5.8 7.3 5.7" stroke="white" strokeOpacity=".65" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
      <span aria-hidden="true">{hearts}</span>
    </span>
  );
}

export function QuizProgress({ questionIndex, feedback }: Omit<QuizStatusProps, "hearts">) {
  const { atoms: t } = useTranslation();
  const totalQuestions = feedback.length;
  const current = questionIndex + 1;
  const label = t.questionProgress
    .replace("{current}", String(current))
    .replace("{total}", String(totalQuestions));

  return (
    <div
      className="flex w-full min-w-0 items-center gap-[min(1%,0.375rem)]"
      role="progressbar"
      aria-label={label}
      aria-valuetext={label}
      aria-valuemin={0}
      aria-valuemax={totalQuestions}
      aria-valuenow={current}
    >
      {feedback.map((answer, index) => (
        <div
          key={index}
          className={cn(
            "h-2 flex-1 rounded-full motion-safe:transition-colors md:h-3",
            answer
              ? answer.is_correct
                ? "bg-green-500 dark:bg-green-600"
                : "bg-red-500 dark:bg-red-600"
              : index === questionIndex
                ? "bg-[#01bfff]"
                : "bg-slate-200 dark:bg-white/15",
          )}
        />
      ))}
    </div>
  );
}
