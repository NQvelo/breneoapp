import { describe, expect, it } from "vitest";
import { jobsSearchLocation, jobsSearchTerm, jobsViewFromLocation } from "./jobsView";
import { searchRecommendedJobs } from "./jobListItem";

describe("section-specific jobs search", () => {
  it("keeps the All Jobs search, filters and page when searching Recommended", () => {
    const original = new URLSearchParams("search=engineer&page=4&skills=React");
    expect(jobsSearchTerm("recommended", original)).toBe("");
    const result = jobsSearchLocation("recommended", original, "  UI design  ");
    const params = new URLSearchParams(result.search);
    expect(jobsViewFromLocation(result)).toBe("recommended");
    expect(jobsSearchTerm("recommended", params)).toBe("UI design");
    expect(jobsSearchTerm("all", params)).toBe("engineer");
    expect(params.get("page")).toBe("4");
    expect(params.get("skills")).toBe("React");
    expect(original.has("recommendedSearch")).toBe(false);
  });

  it("resets only All Jobs pagination and clears each search independently", () => {
    const original = new URLSearchParams("recommendedSearch=designer&page=3");
    expect(jobsSearchTerm("all", original)).toBe("");
    const all = jobsSearchLocation("all", original, "C++");
    const params = new URLSearchParams(all.search);
    expect(jobsViewFromLocation(all)).toBe("all");
    expect(params.get("page")).toBe("1");
    expect(jobsSearchTerm("recommended", params)).toBe("designer");
    const clearAll = jobsSearchLocation("all", params, "  ");
    expect(jobsSearchTerm("recommended", new URLSearchParams(clearAll.search))).toBe("designer");
    expect(jobsSearchTerm("all", new URLSearchParams(clearAll.search))).toBe("");
    const clearRecommended = jobsSearchLocation("recommended", params, "");
    expect(jobsSearchTerm("all", new URLSearchParams(clearRecommended.search))).toBe("C++");
    expect(jobsSearchTerm("recommended", new URLSearchParams(clearRecommended.search))).toBe("");
  });

  it("searches only supplied recommendations, preserving rank and matching across fields", () => {
    const job = { id: "1", title: "UI Designer", company: "Studio", location: "თბილისი", url: "", is_saved: false };
    const jobs = [job, { ...job, id: "2", title: "Engineer" }, { ...job, id: "3", title: "Lead Designer" }];
    expect(searchRecommendedJobs(jobs, "DESIGN studio")).toEqual([jobs[0], jobs[2]]);
    expect(searchRecommendedJobs(jobs, "თბილისი engineer")).toEqual([jobs[1]]);
    expect(searchRecommendedJobs(jobs, "accountant")).toEqual([]);
    expect(searchRecommendedJobs(jobs, "")).toEqual(jobs);
  });
});
