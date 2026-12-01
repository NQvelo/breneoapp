import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchMyJobMatch,
  fetchMyJobMatches,
  isNumericJobId,
  type ApiJobMatch,
  type JobMatchScope,
} from "@/api/jobs/jobMatchesApi";
import { useUserSkillsForMatch } from "@/hooks/useUserSkillsForMatch";

const STALE_MS = 15 * 60 * 1000;

export function useJobMatchList(
  scope: JobMatchScope,
  limit: number,
  enabled: boolean,
) {
  const { user } = useAuth();
  const { userSkills, isLoadingUserSkills } = useUserSkillsForMatch(user?.id);
  return useQuery({
    queryKey: ["job-matches", user?.id, scope, limit, userSkills],
    queryFn: () => fetchMyJobMatches(scope, limit, userSkills),
    enabled: !!user && enabled && !isLoadingUserSkills,
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function useJobMatch(jobId: string | number | null | undefined) {
  const { user } = useAuth();
  const { userSkills, isLoadingUserSkills } = useUserSkillsForMatch(user?.id);
  const id = String(jobId ?? "").trim();
  return useQuery({
    queryKey: ["job-match", user?.id, id, userSkills],
    queryFn: () => fetchMyJobMatch(id, userSkills),
    enabled: !!user && isNumericJobId(id) && !isLoadingUserSkills,
    staleTime: STALE_MS,
    retry: 1,
  });
}

/** Backend match_percent for each visible job. Missing ids are left unset. */
export function useJobMatchByIds(jobIds: Array<string | number | undefined>) {
  const { user } = useAuth();
  const { userSkills, isLoadingUserSkills } = useUserSkillsForMatch(user?.id);
  const idKey = jobIds
    .map((id) => String(id ?? "").trim())
    .filter((id) => isNumericJobId(id))
    .sort()
    .join(",");
  const numericIds = useMemo(
    () => (idKey ? idKey.split(",") : []),
    [idKey],
  );

  const queryDefs = useMemo(
    () =>
      numericIds.map((id) => ({
        queryKey: ["job-match", user?.id, id, userSkills] as const,
        queryFn: () => fetchMyJobMatch(id, userSkills),
        enabled: !!user && !isLoadingUserSkills,
        staleTime: STALE_MS,
        retry: 1,
      })),
    [numericIds, user?.id, userSkills, isLoadingUserSkills],
  );
  const queries = useQueries({ queries: queryDefs });

  const byId = new Map<string, ApiJobMatch>();
  queries.forEach((query, index) => {
    const match = query.data;
    if (match) byId.set(numericIds[index], match);
  });

  return {
    byId,
    isLoading: numericIds.length > 0 && queries.some((query) => query.isLoading),
  };
}

export function matchPercentFor(
  byId: Map<string, ApiJobMatch>,
  jobId: string | number | undefined,
): number | undefined {
  const match = byId.get(String(jobId ?? "").trim());
  return match?.match_percent;
}
