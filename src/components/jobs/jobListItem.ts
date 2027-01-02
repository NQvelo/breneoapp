import type { ApiJobMatch } from "@/api/jobs/jobMatchesApi";
import { formatJobSalaryDisplay } from "@/utils/jobSalaryFormat";
import {
  resolveJobEmploymentType,
  resolveJobWorkArrangement,
} from "@/utils/jobEmploymentDisplay";

export interface JobListItem {
  id: string;
  title: string;
  company: string;
  company_name?: string;
  location: string;
  url: string;
  company_logo?: string;
  is_saved: boolean;
  salary?: string;
  employment_type?: string;
  work_arrangement?: string;
  benefits?: string;
  matchPercentage?: number;
}

export function matchToJobListItem(match: ApiJobMatch, savedJobIds: string[]): JobListItem {
  const company = match.company?.trim() || "Unknown Company";
  const logo = match.company_logo?.trim() || undefined;
  const workMode =
    match.work_mode && match.work_mode.toLowerCase() !== "unknown"
      ? match.work_mode
      : match.workplace_type;
  const card = {
    title: match.title,
    salary: match.salary,
    employment_type: match.employment_type,
    work_mode: workMode,
  };
  return {
    id: String(match.id),
    title: match.title?.trim() || "Untitled Position",
    company,
    company_name: company,
    location: match.location?.trim() || "Location not specified",
    url: "",
    company_logo: logo,
    is_saved: savedJobIds.includes(String(match.id)),
    salary: formatJobSalaryDisplay(card),
    employment_type: resolveJobEmploymentType(card),
    work_arrangement: resolveJobWorkArrangement(card),
    matchPercentage: match.match_percent,
  };
}

export function searchRecommendedJobs<T extends JobListItem>(jobs: T[], query: string): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/);
  if (!terms[0]) return jobs;

  return jobs.filter((job) => {
    const text = [
      job.title, job.company_name, job.company, job.location,
      job.employment_type, job.work_arrangement, job.salary,
    ].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}
