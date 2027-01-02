import { describe, expect, it } from "vitest";
import { searchFiltersFromUI, searchParamsForApi } from "./jobSearchParams";

const filters = {
  country: "",
  countries: ["tbilisi", "batumi"],
  jobTypes: [],
  isRemote: true,
  skills: ["C++", "C#"],
  datePosted: "today",
  salaryMin: 0,
};

describe("public job search filters", () => {
  it("combines city, work mode, skills, date and salary filters", () => {
    const params = searchParamsForApi({
      ...searchFiltersFromUI(filters),
      sort: "salary_asc",
    });
    expect(params).toMatchObject({
      city: "Tbilisi,Batumi",
      country: "Georgia",
      work_mode: "remote",
      skills: "C++,C#",
      skills_match: "any",
      date_posted: "24h",
      salary_min: 0,
      sort: "salary_asc",
    });
    expect(params.title).toBeUndefined();
    expect(params.has_salary).toBeUndefined();
  });

  it("requests undisclosed salaries without contradictory salary bounds", () => {
    const params = searchParamsForApi(
      searchFiltersFromUI({ ...filters, salaryByAgreement: true, salaryMax: 3000 }),
    );
    expect(params.has_salary).toBe(false);
    expect(params.salary_min).toBeUndefined();
    expect(params.salary_max).toBeUndefined();
  });
});
