import { describe, expect, it } from "vitest";
import { formatQuizTimer, getQuizAttempt } from "./quizAttempt";

const question = { options: ["A", "B", "C"], correct_index: 1 };
const questions = [question, question, question];
const wrong = { question_index: 1, is_correct: false, correct_index: 2, explanation: "" };

describe("quiz hearts", () => {
  it("counts each incorrect answer once across retries and revisits", () => {
    expect(getQuizAttempt(questions, [1, null, null], {}).hearts).toBe(2);
    expect(getQuizAttempt(questions, [1, 0, null], {}).hearts).toBe(1);
    expect(getQuizAttempt(questions, [1, 0, 1], {}).hearts).toBe(1);
    expect(getQuizAttempt(questions, [1, 0, 2], {}).hearts).toBe(0);
    expect(getQuizAttempt(questions, [null, null, null], {}).hearts).toBe(2);
  });

  it("waits for remote grading and combines it with local feedback", () => {
    const mixed = [question, { options: question.options }];
    expect(getQuizAttempt(mixed, [0, 1], {}).hearts).toBe(1);
    expect(getQuizAttempt(mixed, [0, 1], { 1: wrong }).hearts).toBe(0);
    expect(getQuizAttempt(mixed, [0, 1], { 1: { ...wrong, is_correct: true } }).hearts).toBe(1);
  });

  it("formats the numeric clock", () => {
    expect(formatQuizTimer(30)).toBe("0:30");
    expect(formatQuizTimer(65)).toBe("1:05");
  });
});
