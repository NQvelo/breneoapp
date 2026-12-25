import type {
  BilingualText,
  Resume,
  ResumeEducation,
  ResumeWorkExperience,
} from "@/api/ats/types";
import { profileApi } from "@/api/profile";
import type {
  EducationEntry,
  EducationPayload,
  WorkExperienceEntry,
  WorkExperiencePayload,
} from "@/api/profile/types";

export const DEFAULT_JOB_TYPE = "Full time";

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function normalizeJobType(value?: string | null): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return DEFAULT_JOB_TYPE;
  if (/^full[\s_-]?time$/i.test(trimmed)) return "Full time";
  if (/^part[\s_-]?time$/i.test(trimmed)) return "Part time";
  if (/^(contract|freelance|contractor)$/i.test(trimmed)) return "Contract";
  if (/^intern(ship)?$/i.test(trimmed)) return "Internship";
  return trimmed;
}

function isPresentLabel(raw: string): boolean {
  return /^(present|current|now|ongoing|till now|to date)$/i.test(raw.trim());
}

function formatDateForMode(
  year: number,
  month: number,
  mode: "start" | "end",
): string {
  const mm = String(month).padStart(2, "0");
  if (mode === "start") {
    return `${year}-${mm}-01`;
  }
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${mm}-${String(lastDay).padStart(2, "0")}`;
}

export function normalizeCvDate(
  raw: string | null | undefined,
  mode: "start" | "end",
): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || isPresentLabel(trimmed)) return undefined;

  const isoFull = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoFull) {
    return trimmed;
  }

  const isoMonth = /^(\d{4})-(\d{1,2})$/.exec(trimmed);
  if (isoMonth) {
    const year = Number(isoMonth[1]);
    const month = Number(isoMonth[2]);
    if (month >= 1 && month <= 12) {
      return formatDateForMode(year, month, mode);
    }
  }

  const slashMonthYear = /^(\d{1,2})[./-](\d{4})$/.exec(trimmed);
  if (slashMonthYear) {
    const month = Number(slashMonthYear[1]);
    const year = Number(slashMonthYear[2]);
    if (month >= 1 && month <= 12) {
      return formatDateForMode(year, month, mode);
    }
  }

  const yearOnly = /^(\d{4})$/.exec(trimmed);
  if (yearOnly) {
    const year = Number(yearOnly[1]);
    return mode === "start" ? `${year}-01-01` : `${year}-12-31`;
  }

  const monthNameYear = /^([a-zA-Z]+)\.?\s+(\d{4})$/.exec(trimmed);
  if (monthNameYear) {
    const month = MONTH_MAP[monthNameYear[1].toLowerCase()];
    const year = Number(monthNameYear[2]);
    if (month) {
      return formatDateForMode(year, month, mode);
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return formatDateForMode(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth() + 1,
      mode,
    );
  }

  return undefined;
}

function normalizeText(value?: string | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function bilingualVariants(text?: Partial<BilingualText> | null): string[] {
  return [normalizeText(text?.en), normalizeText(text?.ka)].filter(Boolean);
}

function matchesBilingual(
  entryText: string | null | undefined,
  cvText: Partial<BilingualText> | null | undefined,
): boolean {
  const target = normalizeText(entryText);
  if (!target) return false;
  return bilingualVariants(cvText).some((variant) => variant === target);
}

function matchWorkExperience(
  entry: WorkExperienceEntry,
  items: ResumeWorkExperience[],
  used: Set<number>,
  fallbackIndex: number,
  sameLength: boolean,
): ResumeWorkExperience | undefined {
  const exactIdx = items.findIndex(
    (item, idx) =>
      !used.has(idx) &&
      matchesBilingual(entry.company, item.company) &&
      matchesBilingual(entry.job_title, item.title),
  );
  if (exactIdx !== -1) {
    used.add(exactIdx);
    return items[exactIdx];
  }

  const companyIdx = items.findIndex(
    (item, idx) => !used.has(idx) && matchesBilingual(entry.company, item.company),
  );
  if (companyIdx !== -1) {
    used.add(companyIdx);
    return items[companyIdx];
  }

  if (sameLength && !used.has(fallbackIndex) && items[fallbackIndex]) {
    used.add(fallbackIndex);
    return items[fallbackIndex];
  }

  return undefined;
}

function matchEducation(
  entry: EducationEntry,
  items: ResumeEducation[],
  used: Set<number>,
  fallbackIndex: number,
  sameLength: boolean,
): ResumeEducation | undefined {
  const exactIdx = items.findIndex(
    (item, idx) =>
      !used.has(idx) &&
      matchesBilingual(entry.school_name, item.school) &&
      (!entry.major || matchesBilingual(entry.major, item.field_of_study)),
  );
  if (exactIdx !== -1) {
    used.add(exactIdx);
    return items[exactIdx];
  }

  const schoolIdx = items.findIndex(
    (item, idx) => !used.has(idx) && matchesBilingual(entry.school_name, item.school),
  );
  if (schoolIdx !== -1) {
    used.add(schoolIdx);
    return items[schoolIdx];
  }

  if (sameLength && !used.has(fallbackIndex) && items[fallbackIndex]) {
    used.add(fallbackIndex);
    return items[fallbackIndex];
  }

  return undefined;
}

/**
 * Ensures work experience entries and education entries created by CV parsing
 * have normalized start/end dates and that every work experience entry has a
 * job_type (defaulting to "Full time").
 */
export async function syncCvDatesAndJobType(parsed: Resume): Promise<void> {
  const [educations, experiences] = await Promise.all([
    profileApi.getEducations().catch(() => [] as EducationEntry[]),
    profileApi.getWorkExperiences().catch(() => [] as WorkExperienceEntry[]),
  ]);

  const cvWorks = Array.isArray(parsed.work_experience)
    ? parsed.work_experience
    : [];
  const cvEdus = Array.isArray(parsed.education) ? parsed.education : [];

  const updates: Promise<unknown>[] = [];

  const usedWorks = new Set<number>();
  const sameWorkLength = experiences.length === cvWorks.length;
  experiences.forEach((entry, index) => {
    const matched = matchWorkExperience(
      entry,
      cvWorks,
      usedWorks,
      index,
      sameWorkLength,
    );
    const patch: Partial<WorkExperiencePayload> = {};

    const desiredJobType = normalizeJobType(
      entry.job_type?.trim() || matched?.job_type,
    );
    if (!entry.job_type?.trim() || entry.job_type !== desiredJobType) {
      patch.job_type = desiredJobType;
    }

    if (matched) {
      const startDate = normalizeCvDate(matched.start_date, "start");
      if (!entry.start_date?.trim() && startDate) {
        patch.start_date = startDate;
      }
      const isCurrent =
        matched.is_current === true ||
        (typeof matched.end_date === "string" && isPresentLabel(matched.end_date));
      if (isCurrent) {
        if (!entry.is_current) {
          patch.is_current = true;
          patch.end_date = null;
        }
      } else {
        const endDate = normalizeCvDate(matched.end_date, "end");
        if (!entry.is_current && !entry.end_date?.trim() && endDate) {
          patch.end_date = endDate;
        }
      }
    }

    if (Object.keys(patch).length > 0) {
      updates.push(profileApi.updateWorkExperience(entry.id, patch));
    }
  });

  const usedEdus = new Set<number>();
  const sameEduLength = educations.length === cvEdus.length;
  educations.forEach((entry, index) => {
    const matched = matchEducation(
      entry,
      cvEdus,
      usedEdus,
      index,
      sameEduLength,
    );
    if (!matched) return;

    const patch: Partial<EducationPayload> = {};
    const startDate = normalizeCvDate(matched.start_date, "start");
    if (!entry.start_date?.trim() && startDate) {
      patch.start_date = startDate;
    }
    const isCurrent =
      matched.is_current === true ||
      (typeof matched.end_date === "string" && isPresentLabel(matched.end_date));
    if (isCurrent) {
      if (!entry.is_current) {
        patch.is_current = true;
        patch.end_date = null;
      }
    } else {
      const endDate = normalizeCvDate(matched.end_date, "end");
      if (!entry.is_current && !entry.end_date?.trim() && endDate) {
        patch.end_date = endDate;
      }
    }

    if (Object.keys(patch).length > 0) {
      updates.push(profileApi.updateEducation(entry.id, patch));
    }
  });

  if (updates.length > 0) {
    await Promise.allSettled(updates);
  }
}
