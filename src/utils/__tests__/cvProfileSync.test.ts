import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Resume } from "@/api/ats/types";
import { profileApi } from "@/api/profile";
import {
  DEFAULT_JOB_TYPE,
  normalizeCvDate,
  normalizeJobType,
  syncCvDatesAndJobType,
} from "@/utils/cvProfileSync";

vi.mock("@/api/profile", () => ({
  profileApi: {
    getEducations: vi.fn(),
    getWorkExperiences: vi.fn(),
    updateEducation: vi.fn(),
    updateWorkExperience: vi.fn(),
  },
}));

const mockedProfileApi = vi.mocked(profileApi);

function makeResume(overrides: Partial<Resume> = {}): Resume {
  return {
    full_name: { en: "Ada Lovelace", ka: "" },
    headline: { en: "", ka: "" },
    email: "",
    phone: "",
    location: { en: "", ka: "" },
    summary: { en: "", ka: "" },
    skills: [],
    languages: [],
    work_experience: [],
    education: [],
    certifications: [],
    language: "en",
    extraction_method: "pdf",
    parser_method: "llm",
    source_filename: "cv.pdf",
    warnings: [],
    ...overrides,
  };
}

describe("normalizeJobType", () => {
  it("defaults empty values to Full time", () => {
    expect(normalizeJobType(undefined)).toBe(DEFAULT_JOB_TYPE);
    expect(normalizeJobType(null)).toBe("Full time");
    expect(normalizeJobType("  ")).toBe("Full time");
  });

  it("normalizes common job type variants", () => {
    expect(normalizeJobType("full-time")).toBe("Full time");
    expect(normalizeJobType("FULL_TIME")).toBe("Full time");
    expect(normalizeJobType("part-time")).toBe("Part time");
    expect(normalizeJobType("contractor")).toBe("Contract");
    expect(normalizeJobType("intern")).toBe("Internship");
  });
});

describe("normalizeCvDate", () => {
  it("normalizes ISO, month, and year strings", () => {
    expect(normalizeCvDate("2023-05-14", "start")).toBe("2023-05-14");
    expect(normalizeCvDate("2023-05", "start")).toBe("2023-05-01");
    expect(normalizeCvDate("2023-02", "end")).toBe("2023-02-28");
    expect(normalizeCvDate("2021", "start")).toBe("2021-01-01");
    expect(normalizeCvDate("2021", "end")).toBe("2021-12-31");
    expect(normalizeCvDate("Jan 2022", "start")).toBe("2022-01-01");
    expect(normalizeCvDate("09/2020", "start")).toBe("2020-09-01");
    expect(normalizeCvDate("Present", "end")).toBeUndefined();
  });
});

describe("syncCvDatesAndJobType", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedProfileApi.updateEducation.mockResolvedValue({} as never);
    mockedProfileApi.updateWorkExperience.mockResolvedValue({} as never);
  });

  it("backfills missing dates and defaults job_type to Full time", async () => {
    mockedProfileApi.getWorkExperiences.mockResolvedValue([
      {
        id: 1,
        company: "Acme Corp",
        job_title: "Engineer",
        job_type: null,
        start_date: "",
        end_date: null,
        is_current: false,
      },
    ]);
    mockedProfileApi.getEducations.mockResolvedValue([
      {
        id: 10,
        school_name: "State University",
        major: "CS",
        start_date: "",
        end_date: null,
        is_current: false,
      },
    ]);

    const resume = makeResume({
      work_experience: [
        {
          title: { en: "Engineer", ka: "" },
          company: { en: "Acme Corp", ka: "" },
          location: { en: "", ka: "" },
          start_date: "Jan 2022",
          end_date: "Present",
          is_current: false,
          description: { en: "", ka: "" },
        },
      ],
      education: [
        {
          school: { en: "State University", ka: "" },
          degree: { en: "BSc", ka: "" },
          field_of_study: { en: "CS", ka: "" },
          start_date: "2018",
          end_date: "2022",
          is_current: false,
        },
      ],
    });

    await syncCvDatesAndJobType(resume);

    expect(mockedProfileApi.updateWorkExperience).toHaveBeenCalledWith(1, {
      job_type: "Full time",
      start_date: "2022-01-01",
      is_current: true,
      end_date: null,
    });
    expect(mockedProfileApi.updateEducation).toHaveBeenCalledWith(10, {
      start_date: "2018-01-01",
      end_date: "2022-12-31",
    });
  });

  it("preserves existing dates and normalizes job_type variant", async () => {
    mockedProfileApi.getWorkExperiences.mockResolvedValue([
      {
        id: 2,
        company: "Beta",
        job_title: "Designer",
        job_type: "part-time",
        start_date: "2020-03-01",
        end_date: "2021-08-31",
        is_current: false,
      },
    ]);
    mockedProfileApi.getEducations.mockResolvedValue([]);

    await syncCvDatesAndJobType(makeResume());

    expect(mockedProfileApi.updateWorkExperience).toHaveBeenCalledWith(2, {
      job_type: "Part time",
    });
  });
});
