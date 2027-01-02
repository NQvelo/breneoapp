import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { jobsSearchLocation, jobsSearchTerm, type JobsView } from "@/components/jobs/jobsView";
import { JobsToolbar } from "@/components/jobs/JobsToolbar";
import { useJobsMobileNav } from "@/components/layout/jobsMobileNavContext";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { JobList, JobListHeading, JobListSkeleton } from "@/components/jobs/JobList";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useUserSkillsForMatch } from "@/hooks/useUserSkillsForMatch";
import { useMySavedApplications } from "@/hooks/useMyApplications";
import { trackEvent } from "@/lib/analytics";
import {
  ChevronDown,
  ChevronsUpDown,
  X,
} from "@/components/icons";
import { JobFilterModal } from "@/components/jobs/JobFilterModal";
import { JobSortModal } from "@/components/jobs/JobSortModal";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { JOB_ROLE_CATEGORIES } from "@/components/jobs/JobSearchPreferenceChips";
import { fetchMyJobMatchSearch } from "@/api/jobs/jobMatchesApi";
import { useMobile } from "@/hooks/use-mobile";
import { georgianCityLabelById } from "@/data/georgian-cities";
import apiClient from "@/api/auth/apiClient";
import { API_ENDPOINTS } from "@/api/auth/endpoints";
import { JobFilters } from "@/api/jobs";
import { searchFiltersFromUI } from "@/api/jobs/jobSearchParams";

function filtersFromSearchParams(searchParams: URLSearchParams): JobFilters {
  const countriesParam = searchParams.get("countries");
  const skillsParam = searchParams.get("skills");
  const jobTypesParam = searchParams.get("jobTypes");
  const isRemoteParam = searchParams.get("isRemote");
  const datePostedParam = searchParams.get("datePosted");
  const salaryMinParam = searchParams.get("salaryMin");
  const salaryMaxParam = searchParams.get("salaryMax");
  const salaryByAgreementParam = searchParams.get("salaryByAgreement");
  const roleCategoryParam = searchParams.get("roleCategory");
  const seniorityParam = searchParams.get("seniority");

  return {
    country: "",
    countries: countriesParam ? countriesParam.split(",").filter(Boolean) : [],
    jobTypes: jobTypesParam ? jobTypesParam.split(",").filter(Boolean) : [],
    isRemote: isRemoteParam === "true",
    datePosted: datePostedParam || undefined,
    skills: skillsParam ? skillsParam.split(",").filter(Boolean) : [],
    salaryMin: salaryMinParam ? parseInt(salaryMinParam, 10) : undefined,
    salaryMax: salaryMaxParam ? parseInt(salaryMaxParam, 10) : undefined,
    salaryByAgreement: salaryByAgreementParam === "true",
    roleCategory: roleCategoryParam
      ? roleCategoryParam.split(",").filter(Boolean)
      : [],
    seniority: seniorityParam ? seniorityParam.split(",").filter(Boolean) : [],
  };
}
import { useLanguage, useTranslation } from "@/contexts/LanguageContext";
// Removed filterTechJobs and filterATSJobs imports - displaying all jobs without filtering
import { cn } from "@/lib/utils";
import { PLATFORM_FILTER_CHIP_CLASS } from "@/lib/chipStyles";
import { formatSalaryFilterLabel } from "@/utils/jobSalaryFormat";
import { matchToJobListItem } from "@/components/jobs/jobListItem";

const RESULT_SORTS = {
  relevance: "relevance",
  date: "date",
  salary_high: "salary_desc",
  salary_low: "salary_asc",
} as const;
type ResultSort = keyof typeof RESULT_SORTS;

const POSTED_WITHIN = ["all", "month", "week", "3days", "day"] as const;
type PostedWithin = (typeof POSTED_WITHIN)[number];

function ResultOptionMenu({
  label,
  options,
  value,
  active,
  modal,
  onChange,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  active: boolean;
  modal: boolean;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || modal) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, modal]);

  const choose = (id: string) => {
    onChange(id);
    setOpen(false);
  };

  const optionsList = (
    <div className={modal ? "space-y-2 px-4 pb-6" : undefined}>
      {options.map((option) => (
        <div
          key={option.id}
          role="button"
          tabIndex={0}
          onClick={() => choose(option.id)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              choose(option.id);
            }
          }}
          className={
            modal
              ? "flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[14px] px-3 py-3.5 text-gray-900 hover:bg-[#e4e4e4] dark:text-gray-100 dark:hover:bg-[#3a3a3a]"
              : "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-gray-900 hover:bg-[#e4e4e4] dark:text-gray-100 dark:hover:bg-[#3a3a3a]"
          }
        >
          <Checkbox
            checked={value === option.id}
            className={
              modal
                ? "pointer-events-none h-6 w-6 shrink-0 rounded-[8px] border-[#e4e4e4] bg-white dark:border-[#3a3a3a] dark:bg-[#2c2c2c] data-[state=checked]:border-breneo-blue data-[state=checked]:bg-breneo-blue"
                : "pointer-events-none h-5 w-5 shrink-0 rounded-[4px] border-[#e4e4e4] bg-white dark:border-[#3a3a3a] dark:bg-[#2c2c2c] data-[state=checked]:border-breneo-blue data-[state=checked]:bg-breneo-blue"
            }
          />
          <span className="min-w-0 flex-1 truncate text-sm">{option.label}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "inline-flex max-w-[220px] items-center gap-1.5 rounded-[14px] px-4 py-2.5 text-sm font-medium transition-colors",
          active
            ? "bg-breneo-blue/10 text-breneo-blue"
            : "bg-white text-gray-700 hover:bg-gray-50 dark:bg-[#3A3A3A] dark:text-gray-200 dark:hover:bg-[#444]",
        )}
      >
        <span className="truncate">{label}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {modal ? (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent className="bg-background">
            <DrawerHeader>
              <DrawerTitle>{label}</DrawerTitle>
            </DrawerHeader>
            {optionsList}
          </DrawerContent>
        </Drawer>
      ) : (
        open && (
          <div className="absolute right-0 top-full z-50 mt-2 w-[min(280px,calc(100vw-2rem))] rounded-[24px] border border-[#e4e4e4] bg-white p-2 shadow-xl dark:border-[#3a3a3a] dark:bg-[#242424]">
            {optionsList}
          </div>
        )
      )}
    </div>
  );
}

const jobTypeLabels: Record<string, string> = {
  FULLTIME: "Full Time",
  PARTTIME: "Part Time",
  CONTRACTOR: "Contractor",
  INTERN: "Intern",
};

// extractJobSkills is now imported from @/utils/jobMatchUtils

// calculateMatchPercentage and getMatchQualityLabel are now imported from @/utils/jobMatchUtils

// Generate AI text explaining why user is a good match
const generateMatchExplanation = (
  matchPercentage: number,
  userSkills: string[],
  jobTitle: string,
  jobSkills: string[],
): string => {
  const matchingSkills = userSkills.filter((userSkill) =>
    jobSkills.some((jobSkill) => {
      const normalizedUser = userSkill.toLowerCase().trim();
      const normalizedJob = jobSkill.toLowerCase().trim();
      return (
        normalizedUser === normalizedJob ||
        normalizedUser.includes(normalizedJob) ||
        normalizedJob.includes(normalizedUser)
      );
    }),
  );

  if (matchPercentage >= 80) {
    if (matchingSkills.length > 0) {
      return `Your strong expertise in ${matchingSkills
        .slice(0, 3)
        .join(
          ", ",
        )} aligns perfectly with this ${jobTitle} role. You have the technical foundation to excel in this position.`;
    }
    return `Your skillset demonstrates excellent alignment with this ${jobTitle} position. You're well-positioned to make an immediate impact.`;
  } else if (matchPercentage >= 60) {
    if (matchingSkills.length > 0) {
      return `Your experience with ${matchingSkills[0]} and related technologies provides a solid foundation for this ${jobTitle} role. With your current skills, you can quickly adapt to the requirements.`;
    }
    return `Your background shows good potential for this ${jobTitle} position. Your existing skills provide a strong base for growth in this role.`;
  } else if (matchPercentage >= 40) {
    return `While there's room to expand your skillset, your current experience offers a starting point for this ${jobTitle} role. Consider building on your existing foundation.`;
  } else {
    return `This ${jobTitle} position may require additional skill development, but your willingness to learn and adapt can help bridge the gap.`;
  }
};

type JobsContentProps = {
  activeView: JobsView;
  children: React.ReactNode;
};

function JobsContent({ activeView, children }: JobsContentProps) {
  const { user } = useAuth();
  const { userSkills, isLoadingUserSkills } = useUserSkillsForMatch(user?.id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobile = useMobile();
  const jobsNav = useJobsMobileNav();
  const searchTerm = jobsSearchTerm(activeView, searchParams);
  const activeFilters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams]);
  const [draftSearch, setDraftSearch] = useState(searchTerm);
  const currentSearch = isMobile ? jobsNav?.searchTerm ?? draftSearch : draftSearch;
  // The filter dialog targets All Jobs. Never submit a Recommended draft to that API.
  const filterSearch = activeView === "all" ? currentSearch.trim() : jobsSearchTerm("all", searchParams);
  const [isFilterModalOpen, setFilterModalOpen] = useState(false);
  const [tempFilters, setTempFilters] = useState(activeFilters);

  const updateUrlWithFilters = useCallback(
    (filters: JobFilters, search: string, pageNum: number) => {
      const params = new URLSearchParams();
      const recommendedSearch = jobsSearchTerm("recommended", searchParams);
      if (recommendedSearch) params.set("recommendedSearch", recommendedSearch);
      if (search) params.set("search", search);
      params.set("page", String(pageNum)); // Always include page (1-based, matches API)
      if (filters.countries.length > 0) {
        params.set("countries", filters.countries.join(","));
      }
      if (filters.skills.length > 0) {
        params.set("skills", filters.skills.join(","));
      }
      if (filters.jobTypes.length > 0) {
        params.set("jobTypes", filters.jobTypes.join(","));
      }
      if (filters.isRemote) {
        params.set("isRemote", "true");
      }
      if (filters.datePosted) {
        params.set("datePosted", filters.datePosted);
      }
      if (filters.salaryMin !== undefined) {
        params.set("salaryMin", String(filters.salaryMin));
      }
      if (filters.salaryMax !== undefined) {
        params.set("salaryMax", String(filters.salaryMax));
      }
      if (filters.salaryByAgreement) {
        params.set("salaryByAgreement", "true");
      }
      if (filters.roleCategory && filters.roleCategory.length > 0) {
        params.set("roleCategory", filters.roleCategory.join(","));
      }
      if (filters.seniority && filters.seniority.length > 0) {
        params.set("seniority", filters.seniority.join(","));
      }
      const sortByParam = searchParams.get("sortBy");
      if (sortByParam && sortByParam !== "relevance") {
        params.set("sortBy", sortByParam);
      }
      navigate({ search: params.toString(), hash: "#all" }, { replace: activeView === "all" });
    },
    [navigate, searchParams, activeView],
  );

  const openFilters = useCallback(() => {
    setTempFilters(activeFilters);
    setFilterModalOpen(true);
  }, [activeFilters]);

  const setNavSearchTerm = jobsNav?.setSearchTerm;
  const registerNavPageHandlers = jobsNav?.registerPageHandlers;

  React.useLayoutEffect(() => {
    setDraftSearch(searchTerm);
    setNavSearchTerm?.(searchTerm);
  }, [activeView, searchTerm, setNavSearchTerm]);

  const submitSearch = useCallback((term: string) => {
    setDraftSearch(term.trim());
    setNavSearchTerm?.(term.trim());
    navigate(jobsSearchLocation(activeView, searchParams, term), { replace: true });
  }, [activeView, navigate, searchParams, setNavSearchTerm]);

  React.useLayoutEffect(() => {
    return registerNavPageHandlers?.({
      onSearch: submitSearch,
      onOpenFilters: openFilters,
    });
  }, [registerNavPageHandlers, submitSearch, openFilters]);

  const handleApplyFilters = () => {
    setFilterModalOpen(false);
    updateUrlWithFilters(tempFilters, filterSearch, 1);
  };

  const handleClearFilters = () => {
    updateUrlWithFilters(filtersFromSearchParams(new URLSearchParams()), filterSearch, 1);
    setFilterModalOpen(false);
  };

  const hasActiveFilters = Object.values(activeFilters).some((value) =>
    Array.isArray(value) ? value.length > 0 : value === 0 || Boolean(value),
  );

  return (
    <div className="max-w-7xl mx-auto py-6 pb-44 px-2 sm:px-6 lg:px-8 md:pb-6">
      <JobsToolbar
        activeView={activeView}
        search={draftSearch}
        onSearchChange={setDraftSearch}
        onSearch={() => submitSearch(draftSearch)}
        onOpenFilters={openFilters}
        hasActiveFilters={hasActiveFilters}
      />
      {activeView === "all" ? (
        <AllJobsSection
          activeFilters={activeFilters}
          updateUrlWithFilters={updateUrlWithFilters}
          userSkills={userSkills}
          isLoadingUserSkills={isLoadingUserSkills}
        />
      ) : children}
      <JobFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setFilterModalOpen(false)}
        filters={tempFilters}
        onFiltersChange={setTempFilters}
        onApply={handleApplyFilters}
        onClear={handleClearFilters}
        userTopSkills={userSkills}
      />
    </div>
  );
}

type AllJobsSectionProps = {
  activeFilters: JobFilters;
  updateUrlWithFilters: (filters: JobFilters, search: string, page: number) => void;
  userSkills: string[];
  isLoadingUserSkills: boolean;
};

const AllJobsSection = ({
  activeFilters, updateUrlWithFilters, userSkills, isLoadingUserSkills,
}: AllJobsSectionProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);
  const t = useTranslation();
  const { language } = useLanguage();

  // Get search term and filters from URL
  const searchTerm = jobsSearchTerm("all", searchParams);
  const page = parseInt(searchParams.get("page") || "1", 10);

  const lastTrackedSearchRef = useRef<string>("");

  useEffect(() => {
    const key = searchParams.toString();
    if (key === lastTrackedSearchRef.current) return;
    lastTrackedSearchRef.current = key;
    const filterCount =
      activeFilters.countries.length +
      activeFilters.skills.length +
      activeFilters.jobTypes.length +
      (activeFilters.isRemote ? 1 : 0) +
      (activeFilters.datePosted ? 1 : 0) +
      (activeFilters.roleCategory?.length ?? 0) +
      (activeFilters.seniority?.length ?? 0) +
      (activeFilters.workMode?.length ?? 0) +
      (activeFilters.company?.length ?? 0) +
      (activeFilters.locationCountry?.length ?? 0);
    trackEvent("job_search_performed", {
      has_query: Boolean(searchTerm.trim()),
      query_length: searchTerm.trim().length,
      filter_count: filterCount,
      page,
    });
  }, [searchParams, searchTerm, activeFilters, page]);

  // Fetch saved jobs
  const { data: savedApplications = [] } = useMySavedApplications(!!user);
  const savedJobs = useMemo(
    () => savedApplications.map((item) => String(item.job_id ?? item.jobId ?? "")),
    [savedApplications],
  );

  const requestedSort = searchParams.get("sortBy");
  const sortBy: ResultSort =
    requestedSort && Object.prototype.hasOwnProperty.call(RESULT_SORTS, requestedSort)
      ? (requestedSort as ResultSort)
      : "relevance";

  const matchSearch = {
    ...searchFiltersFromUI(activeFilters),
    query: searchTerm,
    skills: userSkills,
    sort: RESULT_SORTS[sortBy],
    limit: 100,
  };
  const {
    data: rankedMatches = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["job-match-search", user?.id, matchSearch],
    queryFn: () => fetchMyJobMatchSearch(matchSearch),
    enabled: !!user && !isLoadingUserSkills,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });

  const transformedJobs = useMemo(
    () => rankedMatches.map((match) => matchToJobListItem(match, savedJobs)),
    [rankedMatches, savedJobs],
  );

  const postedWithin: PostedWithin =
    activeFilters.datePosted === "today"
      ? "day"
      : POSTED_WITHIN.includes(activeFilters.datePosted as PostedWithin)
        ? (activeFilters.datePosted as PostedWithin)
        : "all";

  // Employment type is the only filter the search API does not support.
  const regularJobs = useMemo(() => {
    if (!activeFilters.jobTypes.length) return transformedJobs;
    return transformedJobs.filter((job) => {
      const label = (job.employment_type || "").toLowerCase();
      return activeFilters.jobTypes.some((type) => label.includes(type.toLowerCase()));
    });
  }, [transformedJobs, activeFilters.jobTypes]);

  const handleApplySort = (nextSortBy: string, nextPostedWithin: string) => {
    const params = new URLSearchParams(searchParams);
    if (nextSortBy === "relevance") params.delete("sortBy");
    else params.set("sortBy", nextSortBy);
    if (nextPostedWithin === "all") params.delete("datePosted");
    else params.set("datePosted", nextPostedWithin);
    params.set("page", "1");
    navigate({ search: params.toString(), hash: "#all" }, { replace: true });
  };

  const isSortActive = sortBy !== "relevance" || postedWithin !== "all";

  const sortOptions = [
    { id: "relevance", label: t.jobs.sortByRelevance },
    { id: "date", label: t.jobs.sortByDate },
    { id: "salary_high", label: t.jobs.sortHighestSalary },
    { id: "salary_low", label: t.jobs.sortLowestSalary },
  ];
  const postedOptions = [
    { id: "all", label: t.jobs.postedAllTime },
    { id: "month", label: t.jobs.postedPastMonth },
    { id: "week", label: t.jobs.postedPastWeek },
    { id: "3days", label: t.jobs.postedPast3Days },
    { id: "day", label: t.jobs.postedPast24Hours },
  ];

  // Handle removing a skill filter
  const handleRemoveSkill = useCallback(
    (skillToRemove: string) => {
      const newFilters = {
        ...activeFilters,
        skills: activeFilters.skills.filter((skill) => skill !== skillToRemove),
      };
      updateUrlWithFilters(newFilters, searchTerm, 1);
    },
    [activeFilters, searchTerm, updateUrlWithFilters],
  );

  // Handle removing a country filter
  const handleRemoveCountry = useCallback(
    (countryCodeToRemove: string) => {
      const newFilters = {
        ...activeFilters,
        countries: activeFilters.countries.filter(
          (code) => code !== countryCodeToRemove,
        ),
      };
      updateUrlWithFilters(newFilters, searchTerm, 1);
    },
    [activeFilters, searchTerm, updateUrlWithFilters],
  );

  // Handle removing job type filter
  const handleRemoveJobType = useCallback(
    (jobTypeToRemove: string) => {
      const newJobTypes = activeFilters.jobTypes.filter(
        (type) => type !== jobTypeToRemove,
      );
      const newFilters = {
        ...activeFilters,
        jobTypes: newJobTypes,
      };
      updateUrlWithFilters(newFilters, searchTerm, 1);
    },
    [activeFilters, searchTerm, updateUrlWithFilters],
  );

  // Handle removing remote filter
  const handleRemoveRemote = useCallback(() => {
    const newFilters = {
      ...activeFilters,
      isRemote: false,
    };
    updateUrlWithFilters(newFilters, searchTerm, 1);
  }, [activeFilters, searchTerm, updateUrlWithFilters]);

  // Build array of all filter items for active filters display
  const allFilters = useMemo(() => {
    const filters: Array<{
      id: string;
      label: string;
      onRemove: () => void;
      ariaLabel: string;
    }> = [];

    // Skills
    activeFilters.skills.forEach((skill) => {
      filters.push({
        id: `skill-${skill}`,
        label: skill,
        onRemove: () => handleRemoveSkill(skill),
        ariaLabel: `Remove ${skill} filter`,
      });
    });

    (activeFilters.roleCategory ?? []).forEach((categoryId) => {
      const match = JOB_ROLE_CATEGORIES.find((item) => item.value === categoryId);
      const label = match
        ? t.onboarding.roleCategories[match.labelId]
        : categoryId;
      filters.push({
        id: `category-${categoryId}`,
        label,
        onRemove: () => {
          const newFilters = {
            ...activeFilters,
            roleCategory: (activeFilters.roleCategory ?? []).filter(
              (id) => id !== categoryId,
            ),
          };
          updateUrlWithFilters(newFilters, searchTerm, 1);
        },
        ariaLabel: `Remove ${label} filter`,
      });
    });

    (activeFilters.seniority ?? []).forEach((levelId) => {
      const label =
        t.jobs.levels[levelId as keyof typeof t.jobs.levels] ?? levelId;
      filters.push({
        id: `level-${levelId}`,
        label,
        onRemove: () => {
          const newFilters = {
            ...activeFilters,
            seniority: (activeFilters.seniority ?? []).filter(
              (id) => id !== levelId,
            ),
          };
          updateUrlWithFilters(newFilters, searchTerm, 1);
        },
        ariaLabel: `Remove ${label} filter`,
      });
    });

    // Cities (Georgian city ids stored in countries filter field)
    activeFilters.countries.forEach((cityId) => {
      const cityName = georgianCityLabelById(cityId, language);
      filters.push({
        id: `country-${cityId}`,
        label: cityName,
        onRemove: () => handleRemoveCountry(cityId),
        ariaLabel: `Remove ${cityName} filter`,
      });
    });

    // Job Types
    activeFilters.jobTypes.forEach((jobType) => {
      filters.push({
        id: `jobType-${jobType}`,
        label: jobTypeLabels[jobType] || jobType,
        onRemove: () => handleRemoveJobType(jobType),
        ariaLabel: `Remove ${jobTypeLabels[jobType] || jobType} filter`,
      });
    });

    // Remote
    if (activeFilters.isRemote) {
      filters.push({
        id: "remote",
        label: "Remote",
        onRemove: handleRemoveRemote,
        ariaLabel: "Remove Remote filter",
      });
    }

    // Salary Range
    if (
      activeFilters.salaryMin !== undefined ||
      activeFilters.salaryMax !== undefined
    ) {
      const salaryLabel = formatSalaryFilterLabel(
        activeFilters.salaryMin,
        activeFilters.salaryMax,
      );
      filters.push({
        id: "salaryRange",
        label: salaryLabel,
        onRemove: () => {
          const newFilters = {
            ...activeFilters,
            salaryMin: undefined,
            salaryMax: undefined,
          };
          updateUrlWithFilters(newFilters, searchTerm, 1);
        },
        ariaLabel: "Remove Salary filter",
      });
    }

    // Salary By Agreement
    if (activeFilters.salaryByAgreement) {
      filters.push({
        id: "salaryByAgreement",
        label: "Salary By Agreement",
        onRemove: () => {
          const newFilters = {
            ...activeFilters,
            salaryByAgreement: false,
          };
          updateUrlWithFilters(newFilters, searchTerm, 1);
        },
        ariaLabel: "Remove Salary By Agreement filter",
      });
    }

    return filters;
  }, [
    activeFilters,
    searchTerm,
    language,
    handleRemoveSkill,
    handleRemoveCountry,
    handleRemoveJobType,
    handleRemoveRemote,
    updateUrlWithFilters,
    t,
  ]);

  const filtersContainerRef = useRef<HTMLDivElement>(null);
  const [visibleFilterCount, setVisibleFilterCount] = useState(
    allFilters.length,
  );
  const [shouldShowCount, setShouldShowCount] = useState(false);

  useEffect(() => {
    if (allFilters.length === 0) {
      setVisibleFilterCount(0);
      setShouldShowCount(false);
      return;
    }

    // First render all filters to measure height
    setVisibleFilterCount(allFilters.length);

    const checkHeight = () => {
      if (!filtersContainerRef.current) return;

      const container = filtersContainerRef.current;
      const height = container.scrollHeight;
      // Two lines threshold: approximately 100px
      // py-2.5 = 20px total (10px top + 10px bottom)
      // gap-2 = 8px
      // So one line is ~42px (20px badge + 8px gap), two lines ~84px
      // Using 100px as threshold for safety
      const twoLineHeightThreshold = 100;

      if (height > twoLineHeightThreshold) {
        // Binary search to find how many filters fit in 2 lines
        let low = 1;
        let high = allFilters.length;
        let maxVisible = allFilters.length;

        // Create a test container to measure
        const testContainer = document.createElement("div");
        testContainer.className = "flex flex-wrap gap-2";
        testContainer.style.position = "absolute";
        testContainer.style.visibility = "hidden";
        testContainer.style.width = container.offsetWidth + "px";
        testContainer.style.top = "-9999px";
        document.body.appendChild(testContainer);

        // Binary search
        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          testContainer.innerHTML = allFilters
            .slice(0, mid)
            .map(
              (f) =>
                `<div class="flex items-center gap-2 px-4 py-2.5 rounded-[14px] bg-gray-100 dark:bg-[#3A3A3A]"><span class="text-sm font-medium whitespace-nowrap">${f.label}</span><button><svg class="h-4 w-4"></svg></button></div>`,
            )
            .join("");

          if (testContainer.scrollHeight <= twoLineHeightThreshold) {
            maxVisible = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        document.body.removeChild(testContainer);

        if (maxVisible < allFilters.length) {
          setVisibleFilterCount(maxVisible);
          setShouldShowCount(true);
        } else {
          setVisibleFilterCount(allFilters.length);
          setShouldShowCount(false);
        }
      } else {
        setVisibleFilterCount(allFilters.length);
        setShouldShowCount(false);
      }
    };

    // Use requestAnimationFrame to ensure DOM is rendered
    const rafId = requestAnimationFrame(() => {
      setTimeout(checkHeight, 0);
    });

    window.addEventListener("resize", checkHeight);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", checkHeight);
    };
  }, [allFilters]);
  return (
    <>
      <div className="mb-4 flex min-h-10 items-center justify-between gap-2">
        <JobListHeading
          title={t.jobs.allJobsTab}
          count={isLoadingUserSkills || isLoading || error ? undefined : regularJobs.length}
        />
        <button
          type="button"
          onClick={() => setIsSortModalOpen(true)}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-[14px] px-4 py-2.5 text-sm font-medium transition-colors",
            isSortActive
              ? "bg-breneo-blue/10 text-breneo-blue"
              : "bg-white text-gray-700 hover:bg-gray-50 dark:bg-[#3A3A3A] dark:text-gray-200 dark:hover:bg-[#444]",
          )}
        >
          <ChevronsUpDown className="h-4 w-4 shrink-0" />
          <span>{t.jobs.sort}</span>
        </button>
      </div>
      {/* Active Filters Section */}
      {allFilters.length > 0 && (
        <div className="mb-8">
          <h2 className="text-lg font-bold mb-4">{t.jobs.activeFilters}</h2>
          <div ref={filtersContainerRef} className="flex flex-wrap gap-2">
            {allFilters.slice(0, visibleFilterCount).map((filter) => (
              <div
                key={filter.id}
                className={cn(
                  "flex items-center gap-2 px-4 py-2.5 rounded-[14px] transition-colors",
                  PLATFORM_FILTER_CHIP_CLASS,
                )}
              >
                <span className="text-sm font-medium whitespace-nowrap">
                  {filter.label}
                </span>
                <button
                  onClick={filter.onRemove}
                  className="flex-shrink-0 hover:bg-gray-300 dark:hover:bg-gray-600 rounded-full p-0.5 transition-colors"
                  aria-label={filter.ariaLabel}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          {shouldShowCount && allFilters.length > visibleFilterCount && (
            <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              {allFilters.length - visibleFilterCount}+ filters
            </div>
          )}
        </div>
      )}

      {/* Job List */}
      {isLoading ? (
        <JobListSkeleton />
      ) : error ? (
        <Card className="bg-red-50 dark:bg-red-950/20">
          <CardContent className="p-6 text-center">
            <p className="text-red-600">{t.jobs.errorLoading}</p>
          </CardContent>
        </Card>
      ) : regularJobs.length === 0 ? (
        <div className="text-center p-10 rounded-3xl text-muted-foreground bg-muted/30">
          <img
            src="/lovable-uploads/3dicons-travel-front-color.png"
            alt="No data found"
            className="mx-auto h-48 w-48 mb-4 object-contain"
          />
          <h4 className="text-lg font-semibold mb-2">{t.jobs.noJobs}</h4>
          <p className="text-sm">{t.jobs.tryAdjustingFilters}</p>
        </div>
      ) : (
        <JobList jobs={regularJobs} />
      )}

      {!isLoading && regularJobs.length > 0 ? (
        <div className="py-8 text-center">
          <p className="text-base font-semibold text-foreground">
            You're all caught up! ✨
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            You've seen everything for now. Check back soon for new
            opportunities.
          </p>
        </div>
      ) : null}

      <JobSortModal
        isOpen={isSortModalOpen}
        onClose={() => setIsSortModalOpen(false)}
        sortBy={sortBy}
        postedWithin={postedWithin}
        sortOptions={sortOptions}
        postedOptions={postedOptions}
        onApply={handleApplySort}
      />
    </>
  );
};

export default JobsContent;
