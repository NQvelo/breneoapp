import apiClient from "@/api/auth/apiClient";
import { joinList, searchParamsForApi, type SearchFilters } from "./jobSearchParams";

/** One scored job from GET /api/me/job-matches/. */
export interface ApiJobMatch {
  id: number;
  title: string;
  company: string;
  company_logo?: string | null;
  location: string | null;
  posted_at: string | null;
  salary?: string | null;
  employment_type?: string | null;
  work_mode?: string | null;
  workplace_type?: string | null;
  match_percent: number;
  skills_percent: number | null;
  experience_percent: number | null;
  industry_percent: number | null;
}

export type JobMatchScope = "georgia" | "worldwide";

export function isNumericJobId(jobId: string | number | null | undefined): boolean {
  return /^\d+$/.test(String(jobId ?? "").trim());
}

/** Top matches for the logged-in user. The browser does not score these. */
export async function fetchMyJobMatches(
  scope: JobMatchScope,
  limit: number,
  skills: string[] = [],
): Promise<ApiJobMatch[]> {
  const { data } = await apiClient.get<ApiJobMatch[]>("/api/me/job-matches/", {
    params: { scope, limit, skills: joinList(skills) },
  });
  return Array.isArray(data) ? data : [];
}

export interface JobMatchSearchParams extends SearchFilters {
  /** Candidate skills are separate from the vacancy filter (jobSkills). */
  skills?: string[];
  limit?: number;
}

export async function fetchMyJobMatchSearch(
  params: JobMatchSearchParams,
): Promise<ApiJobMatch[]> {
  const { skills, seniority, ...filters } = searchParamsForApi(params);
  const { data } = await apiClient.get<ApiJobMatch[]>("/api/me/job-matches/search/", {
    params: {
      ...filters,
      skills: joinList(params.skills),
      job_skills: skills,
      job_seniority: seniority,
      limit: params.limit ?? 100,
    },
  });
  return Array.isArray(data) ? data : [];
}

/** Score for one job. Same integer the list uses. */
export async function fetchMyJobMatch(
  jobId: string | number,
  skills: string[] = [],
): Promise<ApiJobMatch | null> {
  if (!isNumericJobId(jobId)) return null;
  try {
    const { data } = await apiClient.get<ApiJobMatch>(
      `/api/me/job-matches/${jobId}/`,
      { params: { skills: joinList(skills) } },
    );
    if (!data || typeof data.match_percent !== "number") return null;
    return data;
  } catch {
    return null;
  }
}
