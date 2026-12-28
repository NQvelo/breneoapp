import { renderToStaticMarkup } from "react-dom/server";
import type { LottieHandle, LottieProps } from "lottie-react";
import { describe, expect, it, vi } from "vitest";
import { en } from "@/locales/en";
import { ka } from "@/locales/ka";
import { QuizAnnouncementCard } from "./QuizAnnouncementCard";

const { animation, translations, reducedMotion } = vi.hoisted(() => ({
  animation: vi.fn((_props: LottieProps) => null),
  translations: vi.fn(),
  reducedMotion: vi.fn(() => false),
}));
vi.mock("lottie-react", () => ({ Lottie: animation }));
vi.mock("framer-motion", () => ({
  useReducedMotion: reducedMotion,
  useIsPresent: () => true,
}));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: translations }));

const question = { question: "Which one?", options: ["A", "B", "C"] };

describe("Atoms quiz introduction", () => {
  it("plays the glasses animation once and describes a single question", () => {
    translations.mockReturnValue({ language: "en", t: en });
    const html = renderToStaticMarkup(<QuizAnnouncementCard quiz={question} />);
    expect(html).toContain("Answer 1 question in 30 sec.");
    expect(html).not.toContain("per question");
    expect(animation.mock.lastCall?.[0]).toMatchObject({
      src: "/lovable-uploads/breneo-ai-with-glasses.json",
      autoplay: true,
      loop: false,
    });
  });

  it("shows the final pose without autoplay for reduced motion", () => {
    translations.mockReturnValue({ language: "en", t: en });
    reducedMotion.mockReturnValueOnce(true);
    renderToStaticMarkup(<QuizAnnouncementCard quiz={question} />);
    const props = animation.mock.lastCall![0];
    expect(props.autoplay).toBe(false);
    const seek = vi.fn();
    const ref = props.lottieRef as { current: Pick<LottieHandle, "seek"> };
    ref.current = { seek };
    props.subscriptions?.ready?.();
    expect(seek).toHaveBeenCalledWith({ percent: 100 });
  });

  it.each([
    [2, en, "Answer 2 questions in 1 min.", "30 seconds per question"],
    [5, en, "Answer 5 questions in 2 min 30 sec.", "30 seconds per question"],
    [10, ka, "10 კითხვაზე პასუხის გასაცემად გაქვს 5 წთ.", "თითო კითხვაზე 30 წამი"],
  ] as const)("shows the exact time for %i questions", (count, locale, instruction, pace) => {
    translations.mockReturnValue({ language: locale === ka ? "ka" : "en", t: locale });
    const quiz = { questions: Array(count).fill(question) };
    const html = renderToStaticMarkup(<QuizAnnouncementCard quiz={quiz} compact />);
    expect(html).toContain(locale.atoms.quizEncouragement);
    expect(html).toContain(instruction);
    expect(html).toContain(pace);
  });

  it.each(["en", "ka"] as const)("loads only the %s intro voice", (language) => {
    translations.mockReturnValue({ language, t: language === "ka" ? ka : en });
    const html = renderToStaticMarkup(<QuizAnnouncementCard quiz={question} />);
    expect(html.match(/<audio\b/g)).toHaveLength(1);
    expect(html).toContain(`src="/audio/quiz-intro-${language}.mp3"`);
    expect(html).not.toContain("loop");
  });
});
