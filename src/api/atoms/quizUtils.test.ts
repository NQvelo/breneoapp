import { describe, expect, it } from "vitest";
import {
  buildSubmitQuizBody,
  collectAtomQuiz,
  isMultiQuestionQuiz,
  normalizeAtomLessons,
  normalizeAtomQuiz,
  normalizeQuizQuestions,
} from "./quizUtils";

describe("quizUtils", () => {
  it("keeps atom indexes and adds missing lesson questions in order only once", () => {
    const first = { question: "First?", options: ["A", "B", "C"] };
    const second = { ...first, question: "Second?" };
    const third = { ...first, question: "Third?" };
    const lessons = normalizeAtomLessons([
      { quiz: { questions: [first, second] } },
      { quiz: third },
    ]);
    const quiz = collectAtomQuiz(first, lessons);
    expect(normalizeQuizQuestions(quiz)).toEqual([first, second, third]);
    expect(collectAtomQuiz(quiz, lessons)).toBe(quiz);
    expect(buildSubmitQuizBody(quiz, [0, 2, 1])).toEqual({
      selected_option_indexes: [0, 2, 1],
    });
  });

  it("handles lesson-only questions and preserves the legacy submission format", () => {
    const question = { question: "Only?", options: ["A", "B", "C"] };
    const quiz = collectAtomQuiz(
      normalizeAtomQuiz(null),
      normalizeAtomLessons([{ quiz: question }]),
    );
    expect(normalizeQuizQuestions(quiz)).toEqual([question]);
    expect(buildSubmitQuizBody(quiz, [2])).toEqual({ selected_option_index: 2 });
  });

  it("normalizes multi-question quiz payloads without dropping questions", () => {
    const raw = {
      questions: [
        { question: "Q1?", options: ["A", "B", "C"] },
        { question: "Q2?", options: ["D", "E", "F"] },
      ],
    };

    const normalized = normalizeAtomQuiz(raw);
    expect(isMultiQuestionQuiz(normalized)).toBe(true);
    expect(normalizeQuizQuestions(normalized)).toEqual(raw.questions);
  });

  it("normalizes legacy single-question quiz payloads as a 1-item list", () => {
    const raw = {
      question: "Single?",
      options: ["Opt A", "Opt B", "Opt C"],
    };

    const normalized = normalizeAtomQuiz(raw);
    expect(isMultiQuestionQuiz(normalized)).toBe(false);
    expect(normalizeQuizQuestions(normalized)).toEqual([raw]);
  });

  it("builds multi-question submit payload with selected_option_indexes", () => {
    const quiz = {
      questions: [
        { question: "Q1?", options: ["A", "B", "C"] },
        { question: "Q2?", options: ["D", "E", "F"] },
        { question: "Q3?", options: ["G", "H", "I"] },
      ],
    };

    expect(buildSubmitQuizBody(quiz, [0, 2, 1])).toEqual({
      selected_option_indexes: [0, 2, 1],
    });
  });

  it("supports up to 20 questions in multi-question submit payload", () => {
    const questions = Array.from({ length: 20 }, (_, i) => ({
      question: `Question ${i + 1}?`,
      options: ["A", "B", "C"],
    }));
    const answers = Array.from({ length: 20 }, (_, i) => (i % 3) as 0 | 1 | 2);

    expect(buildSubmitQuizBody({ questions }, answers)).toEqual({
      selected_option_indexes: answers,
    });
  });

  it("throws when multi-question answer count mismatches", () => {
    const quiz = {
      questions: [
        { question: "Q1?", options: ["A", "B", "C"] },
        { question: "Q2?", options: ["D", "E", "F"] },
      ],
    };

    expect(() => buildSubmitQuizBody(quiz, [0])).toThrow(
      "Number of submitted answers must match the number of quiz questions.",
    );
  });

  it("builds legacy single-question submit payload with selected_option_index", () => {
    const quiz = {
      options: ["A", "B", "C"],
    };

    expect(buildSubmitQuizBody(quiz, [2])).toEqual({
      selected_option_index: 2,
    });
  });

  it("normalizes nested lessons array safely", () => {
    expect(normalizeAtomLessons(undefined)).toEqual([]);
    expect(
      normalizeAtomLessons([
        {
          title: "Lesson 1",
          content_cards: [
            { card_index: 0, content_type: "markdown", content_body: "Hi" },
          ],
          quiz: {
            questions: [{ question: "L1Q1?", options: ["A", "B", "C"] }],
          },
        },
      ]),
    ).toEqual([
      {
        title: "Lesson 1",
        content_cards: [
          { card_index: 0, content_type: "markdown", content_body: "Hi" },
        ],
        quiz: {
          questions: [{ question: "L1Q1?", options: ["A", "B", "C"] }],
        },
      },
    ]);
  });
});
