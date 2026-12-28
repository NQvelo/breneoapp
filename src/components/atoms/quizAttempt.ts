import type { AtomQuizOptionIndex, AtomQuizQuestion, AtomQuizQuestionResult } from "@/api/atoms";

export const QUIZ_HEARTS = 2;

export function getQuizAttempt(
  questions: AtomQuizQuestion[],
  selections: (AtomQuizOptionIndex | null)[],
  checks: Record<number, AtomQuizQuestionResult>,
) {
  // Derive lives from unique answered questions so revisiting one costs nothing.
  const feedback = questions.map((question, index) => {
    const answer = selections[index];
    if (answer == null) return null;
    if (checks[index]) return checks[index];
    const correct = question.correct_index;
    if (correct == null || correct < 0) return null;
    return {
      question_index: index,
      correct_index: correct,
      is_correct: answer === correct,
      explanation: question.explanation ?? "",
    };
  });
  const mistakes = feedback.filter((item) => item?.is_correct === false).length;
  return { feedback, hearts: Math.max(0, QUIZ_HEARTS - mistakes) };
}

export function formatQuizTimer(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}
