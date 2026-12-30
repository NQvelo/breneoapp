import apiClient from "@/api/auth/apiClient";
import type { ApiJobMatch } from "./jobMatchesApi";

export type HomeMatch = ApiJobMatch & {
  recommendation_kind?: "related" | "direct";
  impression_token?: string;
};

const queue = new Set<string>();

function enqueue(token: string) {
  if (!queue.size) {
    setTimeout(() => {
      const tokens = [...queue];
      queue.clear();
      for (let i = 0; i < tokens.length; i += 30) {
        void apiClient.post("/api/me/job-matches/impressions/", {
          tokens: tokens.slice(i, i + 30),
        }).catch(() => {
          // Optional measurement must never disrupt navigation.
        });
      }
    }, 100);
  }
  queue.add(token);
}

/** Home impressions are not detail views and never train the ranking. */
export function observeMatchCard(element: Element, token: string) {
  if (typeof IntersectionObserver === "undefined") return;
  let visible = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
  }
  function schedule() {
    clearTimeout(timer);
    if (!visible || document.visibilityState !== "visible") return;
    timer = setTimeout(() => {
      if (visible && document.visibilityState === "visible") enqueue(token);
      stop();
    }, 1000);
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
    schedule();
  }, { threshold: 0.5 });
  document.addEventListener("visibilitychange", schedule);
  observer.observe(element);
  return stop;
}
