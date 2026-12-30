import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { observeMatchCard } from "./matchImpressions";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/auth/apiClient", () => ({ default: { post } }));
let change: (ratio: number) => void;

beforeEach(() => {
  vi.useFakeTimers();
  post.mockReset().mockResolvedValue({});
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: object[]) => void) {
      change = (ratio) => callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]);
    }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("batches distinct visible home cards without sending detail views", async () => {
  for (const token of ["one", "one", "two"]) {
    observeMatchCard({} as Element, token);
    change(0.5);
  }
  await vi.advanceTimersByTimeAsync(1200);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith("/api/me/job-matches/impressions/", { tokens: ["one", "two"] });
});

it("ignores partial, hidden, interrupted and unmounted impressions", async () => {
  const stop = observeMatchCard({} as Element, "one");
  change(0.4);
  await vi.advanceTimersByTimeAsync(1500);
  change(1);
  await vi.advanceTimersByTimeAsync(700);
  Object.assign(document, { visibilityState: "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(1500);
  stop?.();
  expect(post).not.toHaveBeenCalled();
});
