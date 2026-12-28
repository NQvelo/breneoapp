import type {
  AtomLesson,
  AtomMultiQuiz,
  AtomQuiz,
  AtomQuizOptionIndex,
  AtomQuizQuestion,
  AtomSingleQuiz,
} from "./types";

export type AtomQuizSubmitBody =
  | { selected_option_indexes: AtomQuizOptionIndex[] }
  | { selected_option_index: AtomQuizOptionIndex };

function isValidOptionIndex(value: unknown): value is AtomQuizOptionIndex {
  return value === 0 || value === 1 || value === 2;
}

export function isMultiQuestionQuiz(
  quiz: AtomQuiz | null | undefined,
): quiz is AtomMultiQuiz {
  return Boolean(
    quiz &&
      typeof quiz === "object" &&
      "questions" in quiz &&
      Array.isArray(quiz.questions),
  );
}

function normalizeOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((option): option is string => typeof option === "string");
}

function normalizeSingleQuestion(raw: unknown): AtomQuizQuestion {
  const record =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const question =
    typeof record.question === "string" && record.question.trim()
      ? record.question
      : undefined;
  const correct_index =
    typeof record.correct_index === "number" &&
    Number.isInteger(record.correct_index)
      ? record.correct_index
      : undefined;
  const explanation =
    typeof record.explanation === "string" && record.explanation.trim()
      ? record.explanation
      : undefined;

  return {
    ...(question ? { question } : {}),
    options: normalizeOptions(record.options),
    ...(correct_index !== undefined ? { correct_index } : {}),
    ...(explanation ? { explanation } : {}),
  };
}

export function normalizeAtomQuiz(rawQuiz: unknown): AtomQuiz {
  if (
    rawQuiz &&
    typeof rawQuiz === "object" &&
    "questions" in rawQuiz &&
    Array.isArray((rawQuiz as { questions: unknown }).questions)
  ) {
    const questions = (rawQuiz as { questions: unknown[] }).questions.map(
      normalizeSingleQuestion,
    );
    return { questions };
  }

  const single = normalizeSingleQuestion(rawQuiz);
  return single as AtomSingleQuiz;
}

export function normalizeAtomLessons(rawLessons: unknown): AtomLesson[] {
  if (!Array.isArray(rawLessons)) return [];

  return rawLessons
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object"),
    )
    .map((lesson) => ({
      title: typeof lesson.title === "string" ? lesson.title : "",
      content_cards: Array.isArray(lesson.content_cards)
        ? (lesson.content_cards as AtomLesson["content_cards"])
        : [],
      ...(lesson.quiz !== undefined
        ? { quiz: normalizeAtomQuiz(lesson.quiz) }
        : {}),
    }));
}

export function normalizeQuizQuestions(
  quiz: AtomQuiz | null | undefined,
): AtomQuizQuestion[] {
  if (!quiz) return [];

  if (isMultiQuestionQuiz(quiz)) {
    return quiz.questions.map((q) => normalizeSingleQuestion(q));
  }

  const options = normalizeOptions(quiz.options);
  if (options.length === 0) return [];

  return [normalizeSingleQuestion(quiz)];
}

/** Keep the API's question indexes stable, including when it already
 * includes lesson questions in the main quiz. */
export function collectAtomQuiz(quiz: AtomQuiz, lessons: AtomLesson[]): AtomQuiz {
  const questions = normalizeQuizQuestions(quiz);
  const key = (q: AtomQuizQuestion) => JSON.stringify([q.question, q.options]);
  const seen = new Set(questions.map(key));
  const originalCount = questions.length;
  for (const lesson of lessons) {
    const extra = normalizeQuizQuestions(lesson.quiz).filter((q) => !seen.has(key(q)));
    questions.push(...extra);
    extra.forEach((q) => seen.add(key(q)));
  }
  if (questions.length === originalCount) return quiz;
  return questions.length === 1 ? questions[0] : { questions };
}

export function buildSubmitQuizBody(
  quiz: AtomQuiz | null | undefined,
  selectedIndexes: readonly AtomQuizOptionIndex[],
): AtomQuizSubmitBody {
  if (isMultiQuestionQuiz(quiz)) {
    if (selectedIndexes.length !== quiz.questions.length) {
      throw new Error(
        "Number of submitted answers must match the number of quiz questions.",
      );
    }
    if (!selectedIndexes.every(isValidOptionIndex)) {
      throw new Error("Each selected option index must be 0, 1, or 2.");
    }
    return { selected_option_indexes: [...selectedIndexes] };
  }

  const singleIndex = selectedIndexes[0];
  if (!isValidOptionIndex(singleIndex)) {
    throw new Error("Selected option index must be 0, 1, or 2.");
  }
  return { selected_option_index: singleIndex };
}
