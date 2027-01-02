import { georgianCityApiName } from "@/data/georgian-cities";
import type { JobFilters, JobSearchSort } from "./types";

export interface SearchFilters {
  query?: string;
  jobSkills?: string[];
  skillsMatch?: JobFilters["skillsMatch"];
  titles?: string[];
  cities?: string[];
  country?: string;
  locationCountries?: string[];
  workModes?: string[];
  jobSeniorities?: string[];
  roleCategories?: string[];
  companies?: string[];
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  salaryPeriod?: JobFilters["salaryPeriod"];
  hasSalary?: boolean;
  datePosted?: string;
  sort?: JobSearchSort;
}

export function searchFiltersFromUI(filters: JobFilters): SearchFilters {
  // The city picker stores Georgian city IDs in "countries".
  const cityIds = filters.countries;
  const hasSalary = filters.hasSalary ?? (filters.salaryByAgreement ? false : undefined);
  return {
    jobSkills: filters.skills,
    skillsMatch: filters.skillsMatch,
    cities: filters.city?.length ? filters.city : cityIds.map(georgianCityApiName),
    country: cityIds.length ? "Georgia" : filters.country,
    locationCountries: filters.locationCountry,
    workModes: filters.workMode?.length ? filters.workMode : filters.isRemote ? ["remote"] : [],
    jobSeniorities: filters.seniority,
    roleCategories: filters.roleCategory,
    companies: filters.company,
    // "By agreement" excludes posted salaries, so slider bounds cannot apply.
    salaryMin: hasSalary === false ? undefined : filters.salaryMin,
    salaryMax: hasSalary === false ? undefined : filters.salaryMax,
    salaryCurrency: filters.salaryCurrency,
    salaryPeriod: filters.salaryPeriod,
    hasSalary,
    datePosted: filters.datePosted,
  };
}

export function joinList(values?: string[]): string | undefined {
  return values?.map((item) => item.trim()).filter(Boolean).join(",") || undefined;
}

export function searchParamsForApi(filters: SearchFilters) {
  const skills = joinList(filters.jobSkills);
  const date = filters.datePosted;
  return {
    query: filters.query?.trim() || undefined,
    title: joinList(filters.titles),
    skills,
    skills_match: skills ? filters.skillsMatch ?? "any" : undefined,
    city: joinList(filters.cities),
    country: filters.country?.trim() || undefined,
    location_country: joinList(filters.locationCountries),
    work_mode: joinList(filters.workModes)?.toLowerCase(),
    seniority: joinList(filters.jobSeniorities)?.toLowerCase(),
    role_category: joinList(filters.roleCategories),
    company: joinList(filters.companies),
    salary_min: Number.isFinite(filters.salaryMin) ? filters.salaryMin : undefined,
    salary_max: Number.isFinite(filters.salaryMax) ? filters.salaryMax : undefined,
    salary_currency: filters.salaryCurrency?.trim() || undefined,
    salary_period: filters.salaryPeriod,
    has_salary: filters.hasSalary,
    date_posted: date === "day" || date === "today" ? "24h" : date || undefined,
    sort: filters.sort ?? "relevance",
  };
}
