import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/queryClient";
import { observeJobView } from "./jobView";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/auth/apiClient", () => ({ default: { post } }));

describe("candidate detail feedback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "hidden" }));
    post.mockReset().mockResolvedValue({ data: { recorded: true } });
  });

  afterEach(() => {
    queryClient.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("records one visible visit and expires matching results only", async () => {
    const keys = ["job-match", "job-matches", "job-match-search", "jobDetail"];
    for (const key of keys) queryClient.setQueryData([key, 5], {});
    const stop = observeJobView("42");
    await vi.advanceTimersByTimeAsync(2000);
    expect(post).not.toHaveBeenCalled();
    Object.assign(document, { visibilityState: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1100);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1200);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/api/me/job-matches/42/view/");
    expect(keys.map(k => queryClient.getQueryState([k, 5])?.isInvalidated))
      .toEqual([true, true, true, false]);
    stop?.();
  });

  it("ignores invalid IDs and brief visits", async () => {
    Object.assign(document, { visibilityState: "visible" });
    observeJobView("external-job");
    const stop = observeJobView("42");
    await vi.advanceTimersByTimeAsync(500);
    stop?.();
    await vi.advanceTimersByTimeAsync(1100);
    expect(post).not.toHaveBeenCalled();
  });
});
