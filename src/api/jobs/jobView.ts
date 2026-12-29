import apiClient from "@/api/auth/apiClient";
import { invalidateJobMatches } from "@/queryClient";

/** Mounted detail only. Background hydration and match lookups never call this. */
export function observeJobView(jobId: string) {
  if (!/^[1-9]\d*$/.test(jobId)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule() {
    clearTimeout(timer);
    if (document.visibilityState !== "visible") return;
    timer = setTimeout(() => {
      document.removeEventListener("visibilitychange", schedule);
      void apiClient.post<{ recorded: boolean }>(`/api/me/job-matches/${jobId}/view/`)
        .then(({ data }) => {
          if (data.recorded) invalidateJobMatches();
        })
        .catch(() => {
          // Feedback is optional. Never interrupt the job detail page.
        });
    }, 1000);
  }

  document.addEventListener("visibilitychange", schedule);
  schedule();
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
  };
}
