import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));

vi.mock("@/api/auth/apiClient", () => ({
  default: { get: getMock },
}));

import {
  fetchMyJobMatchSearch,
  fetchMyJobMatches,
} from "@/api/jobs/jobMatchesApi";

describe("jobMatchesApi skill matching", () => {
  beforeEach(() => {
    getMock.mockReset().mockResolvedValue({ data: [] });
  });

  it("sends user skills with the matched jobs request", async () => {
    await fetchMyJobMatches("georgia", 9, ["typescript", "react"]);

    expect(getMock).toHaveBeenCalledWith("/api/me/job-matches/", {
      params: {
        scope: "georgia",
        limit: 9,
        skills: "typescript,react",
      },
    });
  });

  it("keeps zero-match vacancies in manual search results", async () => {
    const rows = [
      { id: 1, title: "Product Designer", match_percent: 87 },
      { id: 2, title: "Backend developer", match_percent: 0 },
    ];
    getMock.mockResolvedValueOnce({ data: rows });
    expect(await fetchMyJobMatchSearch({})).toEqual(rows);
  });

  it("sends user skills with the matched job search request", async () => {
    await fetchMyJobMatchSearch({
      query: "developer",
      skills: ["typescript", "react"],
    });

    expect(getMock).toHaveBeenCalledWith(
      "/api/me/job-matches/search/",
      expect.objectContaining({
        params: expect.objectContaining({
          query: "developer",
          skills: "typescript,react",
        }),
      }),
    );
  });
});

describe("job search filters", () => {
  it("keeps job skills separate and preserves the server order and zero scores", async () => {
    const data = [{ id: 1, match_percent: 0 }, { id: 2, match_percent: 90 }];
    getMock.mockResolvedValueOnce({ data });
    const result = await fetchMyJobMatchSearch({
      skills: ["React"],
      jobSkills: ["C++", "C#"],
      skillsMatch: "all",
      jobSeniorities: ["mid", "senior"],
      workModes: ["remote", "hybrid"],
      cities: ["თბილისი"],
      companies: ["Data & AI"],
      roleCategories: ["backend"],
      salaryMin: 0,
      salaryMax: 5000,
      salaryCurrency: "GEL",
      salaryPeriod: "month",
      datePosted: "day",
      sort: "salary_desc",
    });

    expect(getMock).toHaveBeenLastCalledWith("/api/me/job-matches/search/", {
      params: expect.objectContaining({
        skills: "React",
        job_skills: "C++,C#",
        skills_match: "all",
        job_seniority: "mid,senior",
        work_mode: "remote,hybrid",
        city: "თბილისი",
        company: "Data & AI",
        role_category: "backend",
        salary_min: 0,
        salary_max: 5000,
        salary_currency: "GEL",
        salary_period: "month",
        date_posted: "24h",
        sort: "salary_desc",
      }),
    });
    expect(result).toEqual(data);
  });
});
