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
