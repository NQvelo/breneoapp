import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient();

const matchKeys = new Set(["job-matches", "job-match", "job-match-search"]);

export function invalidateJobMatches() {
  void queryClient.invalidateQueries({
    predicate: ({ queryKey }) => matchKeys.has(String(queryKey[0])),
  });
}
