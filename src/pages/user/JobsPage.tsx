import React, { useState, useEffect, useCallback, useMemo } from "react";
import { jobsSearchTerm, jobsViewFromLocation } from "@/components/jobs/jobsView";
import JobsContent from "./JobSearchResultsPage";
import { useLocation, useSearchParams, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { DashboardProfileWelcome } from "@/components/home/DashboardProfileWelcome";
import { JobList, JobListHeading, JobListSkeleton } from "@/components/jobs/JobList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useNeedsProfileForMatching } from "@/hooks/useNeedsProfileForMatching";
import { useMySavedApplications } from "@/hooks/useMyApplications";
import {
  AlertCircle,
  Filter,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  Users,
  PiggyBank,
  TrendingUp,
  UtensilsCrossed,
  Truck,
  Tag,
  Sun,
  Code,
  Database,
  Globe,
  Palette,
  BarChart3,
  Shield,
  Zap,
  Cpu,
  Network,
  Smartphone,
  Cloud,
  Settings,
  Rocket,
  Target,
  Lightbulb,
  Music,
  Camera,
  Video,
  PenTool,
  Gamepad2,
  GraduationCap,
  Languages,
  MessageSquare,
  ShoppingCart,
  Factory,
  Stethoscope,
  Scale,
  Car,
  Plane,
  Ship,
  Coffee,
  Utensils,
  Hammer,
  Paintbrush,
  Loader2,
} from "@/components/icons";
import { useLanguage } from "@/contexts/LanguageContext";
import type { JobDetail } from "@/api/jobs/types";
import { matchToJobListItem, searchRecommendedJobs, type JobListItem } from "@/components/jobs/jobListItem";
import { matchJobAsShownOnJobPost } from "@/utils/displayedJobMatch";
import { useUserSkillsForMatch } from "@/hooks/useUserSkillsForMatch";
import { useUserExperienceForMatch } from "@/hooks/useUserExperienceForMatch";
import {
  matchPercentFor,
  useJobMatchByIds,
  useJobMatchList,
} from "@/hooks/useBackendJobMatches";
import { takeTopExperienceScoredJobs } from "@/utils/topExperienceJobs";
import { API_ENDPOINTS } from "@/api/auth/endpoints";
import { jobService, JobFilters, ApiJob } from "@/api/jobs";
// Removed filterTechJobs and filterATSJobs imports - displaying all jobs without filtering
import { formatJobSalaryDisplay } from "@/utils/jobSalaryFormat";
import {
  resolveJobEmploymentType,
  resolveJobWorkArrangement,
} from "@/utils/jobEmploymentDisplay";

interface Job extends JobListItem {
  experiencePercent?: number | null;
}

// Skill icon mapping - maps skill names to appropriate icons
const getSkillIcon = (
  skill: string,
): React.ComponentType<{ className?: string }> => {
  const skillLower = skill.toLowerCase();

  // Programming & Tech
  if (
    skillLower.includes("javascript") ||
    skillLower.includes("js") ||
    skillLower.includes("react") ||
    skillLower.includes("node")
  )
    return Code;
  if (
    skillLower.includes("python") ||
    skillLower.includes("django") ||
    skillLower.includes("flask")
  )
    return Code;
  if (skillLower.includes("java") || skillLower.includes("kotlin")) return Code;
  if (
    skillLower.includes("c++") ||
    skillLower.includes("c#") ||
    skillLower.includes("csharp")
  )
    return Code;
  if (
    skillLower.includes("php") ||
    skillLower.includes("ruby") ||
    skillLower.includes("go") ||
    skillLower.includes("rust")
  )
    return Code;
  if (
    skillLower.includes("database") ||
    skillLower.includes("sql") ||
    skillLower.includes("mysql") ||
    skillLower.includes("postgresql") ||
    skillLower.includes("mongodb")
  )
    return Database;
  if (
    skillLower.includes("cloud") ||
    skillLower.includes("aws") ||
    skillLower.includes("azure") ||
    skillLower.includes("gcp")
  )
    return Cloud;
  if (
    skillLower.includes("network") ||
    skillLower.includes("devops") ||
    skillLower.includes("docker") ||
    skillLower.includes("kubernetes")
  )
    return Network;
  if (
    skillLower.includes("mobile") ||
    skillLower.includes("ios") ||
    skillLower.includes("android") ||
    skillLower.includes("flutter") ||
    skillLower.includes("react native")
  )
    return Smartphone;
  if (
    skillLower.includes("web") ||
    skillLower.includes("html") ||
    skillLower.includes("css")
  )
    return Globe;
  if (
    skillLower.includes("security") ||
    skillLower.includes("cyber") ||
    skillLower.includes("encryption")
  )
    return Shield;
  if (
    skillLower.includes("ai") ||
    skillLower.includes("machine learning") ||
    skillLower.includes("data science") ||
    skillLower.includes("analytics")
  )
    return Cpu;
  if (
    skillLower.includes("ui") ||
    skillLower.includes("ux") ||
    skillLower.includes("design") ||
    skillLower.includes("figma") ||
    skillLower.includes("sketch")
  )
    return Palette;
  if (
    skillLower.includes("graphic") ||
    skillLower.includes("illustration") ||
    skillLower.includes("photoshop") ||
    skillLower.includes("illustrator")
  )
    return Paintbrush;

  // Business & Management
  if (
    skillLower.includes("sales") ||
    skillLower.includes("marketing") ||
    skillLower.includes("business")
  )
    return TrendingUp;
  if (
    skillLower.includes("finance") ||
    skillLower.includes("accounting") ||
    skillLower.includes("banking")
  )
    return PiggyBank;
  if (
    skillLower.includes("management") ||
    skillLower.includes("leadership") ||
    skillLower.includes("project")
  )
    return BarChart3;
  if (
    skillLower.includes("communication") ||
    skillLower.includes("presentation") ||
    skillLower.includes("public speaking")
  )
    return MessageSquare;
  if (skillLower.includes("customer service") || skillLower.includes("support"))
    return Users;

  // Creative & Arts
  if (
    skillLower.includes("music") ||
    skillLower.includes("audio") ||
    skillLower.includes("sound")
  )
    return Music;
  if (
    skillLower.includes("video") ||
    skillLower.includes("editing") ||
    skillLower.includes("film") ||
    skillLower.includes("production")
  )
    return Video;
  if (skillLower.includes("photography") || skillLower.includes("photo"))
    return Camera;
  if (
    skillLower.includes("writing") ||
    skillLower.includes("content") ||
    skillLower.includes("copywriting")
  )
    return PenTool;
  if (skillLower.includes("game") || skillLower.includes("gaming"))
    return Gamepad2;

  // Education & Training
  if (
    skillLower.includes("teaching") ||
    skillLower.includes("education") ||
    skillLower.includes("training") ||
    skillLower.includes("tutor")
  )
    return GraduationCap;
  if (
    skillLower.includes("language") ||
    skillLower.includes("translation") ||
    skillLower.includes("interpreter")
  )
    return Languages;

  // Healthcare & Service
  if (
    skillLower.includes("health") ||
    skillLower.includes("medical") ||
    skillLower.includes("nursing") ||
    skillLower.includes("care")
  )
    return Stethoscope;
  if (
    skillLower.includes("legal") ||
    skillLower.includes("law") ||
    skillLower.includes("attorney")
  )
    return Scale;

  // Hospitality & Food
  if (
    skillLower.includes("hospitality") ||
    skillLower.includes("hotel") ||
    skillLower.includes("restaurant") ||
    skillLower.includes("cooking") ||
    skillLower.includes("chef")
  )
    return Utensils;
  if (skillLower.includes("coffee") || skillLower.includes("barista"))
    return Coffee;

  // Trade & Manual
  if (
    skillLower.includes("construction") ||
    skillLower.includes("carpentry") ||
    skillLower.includes("plumbing") ||
    skillLower.includes("electrician")
  )
    return Hammer;
  if (
    skillLower.includes("automotive") ||
    skillLower.includes("mechanic") ||
    skillLower.includes("car")
  )
    return Car;
  if (
    skillLower.includes("logistics") ||
    skillLower.includes("warehouse") ||
    skillLower.includes("shipping")
  )
    return Truck;
  if (
    skillLower.includes("aviation") ||
    skillLower.includes("pilot") ||
    skillLower.includes("airline")
  )
    return Plane;
  if (
    skillLower.includes("maritime") ||
    skillLower.includes("sailor") ||
    skillLower.includes("ship")
  )
    return Ship;

  // Retail & Commerce
  if (
    skillLower.includes("retail") ||
    skillLower.includes("sales") ||
    skillLower.includes("store")
  )
    return ShoppingCart;

  // Manufacturing & Industry
  if (
    skillLower.includes("manufacturing") ||
    skillLower.includes("production") ||
    skillLower.includes("factory")
  )
    return Factory;
  if (
    skillLower.includes("engineering") ||
    skillLower.includes("mechanical") ||
    skillLower.includes("electrical")
  )
    return Settings;

  // General
  if (
    skillLower.includes("problem solving") ||
    skillLower.includes("analytical") ||
    skillLower.includes("critical thinking")
  )
    return Lightbulb;
  if (skillLower.includes("teamwork") || skillLower.includes("collaboration"))
    return Users;
  if (skillLower.includes("creativity") || skillLower.includes("innovation"))
    return Rocket;
  if (skillLower.includes("organization") || skillLower.includes("planning"))
    return Target;
  if (
    skillLower.includes("time management") ||
    skillLower.includes("efficiency")
  )
    return Zap;

  // Default fallback icons
  return Briefcase;
};

// Skill color mapping
const getSkillColor = (skill: string, index: number): string => {
  const colors = [
    "text-blue-500",
    "text-breneo-accent",
    "text-orange-500",
    "text-teal-500",
    "text-purple-500",
    "text-green-500",
    "text-red-500",
    "text-yellow-500",
    "text-pink-500",
    "text-indigo-500",
  ];
  return colors[index % colors.length];
};

const isAvailableListing = (job: ApiJob): boolean => {
  const active = (job as { is_active?: boolean | number | null }).is_active;
  return active !== false && active !== 0;
};

// Fetch all internship jobs without any filtering
const fetchInternshipJobs = async (
  page: number = 1,
): Promise<{
  jobs: ApiJob[];
  hasMore: boolean;
  total: number;
}> => {
  try {
    console.log(
      `🚀 fetchInternshipJobs called - fetching internship jobs page ${page}`,
    );

    const response = await jobService.fetchActiveJobs({
      query: "",
      titleFilter: "intern,internship",
      filters: {
        country: undefined,
        countries: [], // No country filtering
        jobTypes: ["INTERN"], // Client-side employment type filter after fetch
        isRemote: false,
        datePosted: "week",
        skills: [],
        salaryMin: undefined,
        salaryMax: undefined,
        salaryByAgreement: undefined,
      },
      page: page,
      pageSize: 50, // Fetch more jobs per page
    });

    // Validate that we got jobs back
    if (!response || !Array.isArray(response.jobs)) {
      console.warn("Invalid response format from job service:", response);
      return { jobs: [], hasMore: false, total: 0 };
    }

    // Filter out jobs without valid IDs
    const validJobs = response.jobs.filter((job) => {
      const jobId = String(job.id || "");
      return jobId.trim() !== "" && isAvailableListing(job);
    });

    // Return valid internship jobs with pagination info
    return {
      jobs: validJobs,
      hasMore: response.hasMore ?? false,
      total: response.total || validJobs.length,
    };
  } catch (error) {
    console.error("Error fetching internship jobs:", error);
    return { jobs: [], hasMore: false, total: 0 };
  }
};

// Fetch latest regular jobs - filtered like JobSearchResultsPage
const fetchLatestJobs = async (
  page: number = 1,
  filters: JobFilters,
  userTopSkills: string[] = [],
): Promise<{
  jobs: ApiJob[];
  hasMore: boolean;
  total: number;
}> => {
  try {
    console.log(
      `🚀 fetchLatestJobs called - fetching regular jobs page ${page} with filters:`,
      filters,
    );

    // Check if all interests are selected (like JobSearchResultsPage does)
    const allInterestsSelected =
      userTopSkills.length > 0 &&
      filters.skills.length > 0 &&
      userTopSkills.every((skill) => filters.skills.includes(skill)) &&
      filters.skills.length === userTopSkills.length;

    // Prepare filters for API call (same as JobSearchResultsPage)
    const filtersForAPI: JobFilters = {
      ...filters,
      // If all interests selected, clear skills filter to get all jobs
      skills: allInterestsSelected ? [] : filters.skills,
    };

    const response = await jobService.fetchActiveJobs({
      query: "",
      filters: filtersForAPI,
      page: page,
      pageSize: 12, // Fetch 12 jobs per page
    });

    // Validate that we got jobs back
    if (!response || !Array.isArray(response.jobs)) {
      console.warn("Invalid response format from job service:", response);
      return { jobs: [], hasMore: false, total: 0 };
    }

    // Filter out jobs without valid IDs
    let validJobs = response.jobs.filter((job) => {
      const jobId = job.id || "";
      return jobId.trim() !== "" && isAvailableListing(job);
    });

    // Apply client-side salary filtering (same as JobSearchResultsPage)
    if (
      filters.salaryMin !== undefined ||
      filters.salaryMax !== undefined ||
      filters.salaryByAgreement
    ) {
      validJobs = validJobs.filter((job) => {
        const minSalary = job.job_min_salary || job.min_salary;
        const maxSalary = job.job_max_salary || job.max_salary;

        // If "by agreement" is checked, include jobs without salary info
        if (filters.salaryByAgreement && !minSalary && !maxSalary) {
          return true;
        }

        // If no salary info and "by agreement" is not checked, exclude if salary filters are set
        if (!minSalary && !maxSalary && !filters.salaryByAgreement) {
          // If salary filters are set, exclude jobs without salary
          if (
            filters.salaryMin !== undefined ||
            filters.salaryMax !== undefined
          ) {
            return false;
          }
          return true;
        }

        // Check if job salary matches the range
        if (
          filters.salaryMin !== undefined &&
          maxSalary &&
          maxSalary < filters.salaryMin
        ) {
          return false;
        }
        if (
          filters.salaryMax !== undefined &&
          minSalary &&
          minSalary > filters.salaryMax
        ) {
          return false;
        }

        return true;
      });
    }

    console.log(
      `✅ fetchLatestJobs: ${validJobs.length} jobs found after filtering`,
    );

    // Return valid jobs with pagination info
    return {
      jobs: validJobs,
      hasMore: response.hasMore ?? false,
      total: response.total ?? validJobs.length,
    };
  } catch (error) {
    console.error("Error fetching latest jobs:", error);
    return { jobs: [], hasMore: false, total: 0 };
  }
};

// Fetch remote jobs filtered by user skills
const fetchRemoteJobs = async (
  page: number = 1,
  userTopSkills: string[] = [],
): Promise<{
  jobs: ApiJob[];
  hasMore: boolean;
  total: number;
}> => {
  try {
    console.log(
      `🚀 fetchRemoteJobs called - fetching remote jobs page ${page} with skills:`,
      userTopSkills,
    );

    const response = await jobService.fetchActiveJobs({
      query: "",
      filters: {
        country: undefined,
        countries: [],
        jobTypes: [],
        isRemote: true, // GET /api/search work_mode=remote
        datePosted: "week",
        skills: [],
        salaryMin: undefined,
        salaryMax: undefined,
        salaryByAgreement: undefined,
      },
      page: page,
      pageSize: 50,
    });

    console.log(`📊 fetchRemoteJobs response:`, {
      totalJobs: response.jobs?.length || 0,
      hasMore: response.hasMore,
      sampleJob: response.jobs?.[0] || null,
    });

    // Validate that we got jobs back
    if (!response || !Array.isArray(response.jobs)) {
      console.warn("Invalid response format from job service:", response);
      return { jobs: [], hasMore: false, total: 0 };
    }

    // Filter out jobs without valid IDs
    const validJobs = response.jobs.filter((job) => {
      const jobId = String(job.id || "");
      return jobId.trim() !== "" && isAvailableListing(job);
    });

    console.log(
      `✅ fetchRemoteJobs: ${validJobs.length} valid remote jobs found`,
    );

    // Return valid remote jobs with pagination info
    return {
      jobs: validJobs,
      hasMore: response.hasMore ?? false,
      total: response.total || validJobs.length,
    };
  } catch (error) {
    console.error("❌ Error fetching remote jobs:", error);
    return { jobs: [], hasMore: false, total: 0 };
  }
};

// Short-lived paint cache only. The jobs query always refetches so closed
// listings are not kept after they stop being available.
const LATEST_JOBS_CACHE_KEY = "jobsPage_latestJobs";
const LATEST_JOBS_CACHE_TTL_MS = 2 * 60 * 1000;

interface LatestJobsCacheEntry {
  jobs: ApiJob[];
  hasMore: boolean;
  total: number;
  timestamp: number;
}

const clearCachedLatestJobs = () => {
  try {
    sessionStorage.removeItem(LATEST_JOBS_CACHE_KEY);
  } catch {
    // ignore
  }
};

const getCachedLatestJobs = (): {
  jobs: ApiJob[];
  hasMore: boolean;
  total: number;
} | null => {
  try {
    const raw = sessionStorage.getItem(LATEST_JOBS_CACHE_KEY);
    if (!raw) return null;
    const entry: LatestJobsCacheEntry = JSON.parse(raw);
    if (
      !entry ||
      !Array.isArray(entry.jobs) ||
      Date.now() - entry.timestamp > LATEST_JOBS_CACHE_TTL_MS
    ) {
      clearCachedLatestJobs();
      return null;
    }
    const jobs = entry.jobs.filter(isAvailableListing);
    if (jobs.length === 0) {
      clearCachedLatestJobs();
      return null;
    }
    return {
      jobs,
      hasMore: entry.hasMore ?? false,
      total: entry.total ?? jobs.length,
    };
  } catch {
    clearCachedLatestJobs();
    return null;
  }
};

const setCachedLatestJobs = (data: {
  jobs: ApiJob[];
  hasMore: boolean;
  total: number;
}) => {
  const jobs = data.jobs.filter(isAvailableListing);
  if (jobs.length === 0) {
    clearCachedLatestJobs();
    return;
  }
  try {
    sessionStorage.setItem(
      LATEST_JOBS_CACHE_KEY,
      JSON.stringify({
        jobs,
        hasMore: data.hasMore,
        total: data.total,
        timestamp: Date.now(),
      } satisfies LatestJobsCacheEntry),
    );
  } catch {
    // ignore
  }
};

const JobsPage = () => {
  const { user } = useAuth();
  const location = useLocation();
  const view = jobsViewFromLocation(location);
  const sectionRef = React.useRef<HTMLElement>(null);
  const previousView = React.useRef(view);

  React.useLayoutEffect(() => {
    if (previousView.current !== view) {
      // Scroll the container, preserving the space above the toolbar for the header.
      sectionRef.current?.closest("[data-dashboard-main]")?.scrollTo({ top: 0 });
      window.scrollTo({ top: 0 });
      previousView.current = view;
    }
  }, [view]);

  const { t } = useLanguage();
  const { showProfileWelcome, isCheckingProfile } = useNeedsProfileForMatching(
    view === "recommended" ? user?.id : undefined,
  );

  return (
    <DashboardLayout>
      <section
        ref={sectionRef}
        data-jobs-page=""
        aria-label={view === "all" ? t.jobs.allJobsTab : t.jobs.recommendedTab}
      >
        <JobsContent activeView={view}>
          {showProfileWelcome ? (
            <DashboardProfileWelcome />
          ) : isCheckingProfile ? (
            <Skeleton className="h-72 w-full rounded-3xl" />
          ) : (
            <RecommendedJobsSection />
          )}
        </JobsContent>
      </section>
    </DashboardLayout>
  );
};

const RecommendedJobsSection = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const recommendedSearch = jobsSearchTerm("recommended", searchParams);

  // Same skills as the job post page, so internship and remote cards still score locally.
  const { userSkills: userSkillsForMatch } = useUserSkillsForMatch(user?.id);
  const { experience, hasWorkExperience } = useUserExperienceForMatch(user?.id);
  const georgiaMatches = useJobMatchList("georgia", 9, !!user);
  const worldwideMatches = useJobMatchList("worldwide", 9, !!user);
  const topMatchesLoading =
    georgiaMatches.isLoading || worldwideMatches.isLoading;

  // Pagination state for regular jobs
  const [regularJobsPage, setRegularJobsPage] = useState(1);
  const [allRegularJobs, setAllRegularJobs] = useState<ApiJob[]>([]);
  const [hasMoreRegularJobs, setHasMoreRegularJobs] = useState(false);
  const [isLoadingMoreRegular, setIsLoadingMoreRegular] = useState(false);

  // Pagination state for internship jobs
  const [internshipJobsPage, setInternshipJobsPage] = useState(1);
  const [allInternshipJobs, setAllInternshipJobs] = useState<ApiJob[]>([]);
  const [hasMoreInternshipJobs, setHasMoreInternshipJobs] = useState(false);
  const [isLoadingMoreInternship, setIsLoadingMoreInternship] = useState(false);

  // Pagination state for remote jobs
  const [remoteJobsPage, setRemoteJobsPage] = useState(1);
  const [allRemoteJobs, setAllRemoteJobs] = useState<ApiJob[]>([]);
  const [hasMoreRemoteJobs, setHasMoreRemoteJobs] = useState(false);
  const [isLoadingMoreRemote, setIsLoadingMoreRemote] = useState(false);

  const { data: savedApplications = [] } = useMySavedApplications(!!user);
  const savedJobs = useMemo(
    () => savedApplications.map((item) => String(item.job_id ?? item.jobId ?? "")),
    [savedApplications],
  );

  // Fetch latest regular jobs: no filters, display latest 9 by date
  const {
    data: jobsData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["latestJobs"],
    queryFn: async () => {
      try {
        const response = await jobService.fetchActiveJobs({
          query: "",
          filters: {
            country: undefined,
            countries: [],
            jobTypes: [],
            isRemote: false,
            datePosted: undefined, // No date filter - get all jobs, we show latest 9
            skills: [],
            salaryMin: undefined,
            salaryMax: undefined,
            salaryByAgreement: undefined,
          },
          page: 1,
          pageSize: 100,
        });

        if (!response || !Array.isArray(response.jobs)) {
          clearCachedLatestJobs();
          return { jobs: [], hasMore: false, total: 0 };
        }

        const validJobs = response.jobs.filter((job) => {
          const jobId = String(job.id || job.job_id || "");
          return jobId.trim() !== "" && isAvailableListing(job);
        });

        const result = {
          jobs: validJobs,
          hasMore: response.hasMore ?? false,
          total: response.total ?? validJobs.length,
        };
        setCachedLatestJobs(result);
        return result;
      } catch (error) {
        clearCachedLatestJobs();
        console.error("❌ Error fetching jobs:", error);
        throw error;
      }
    },
    placeholderData: () => getCachedLatestJobs() ?? undefined,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    refetchOnReconnect: true,
    staleTime: 0,
    gcTime: 60 * 1000,
    retry: 2,
    retryDelay: 1000,
    enabled: true,
  });

  // Fetch all internship jobs without any filtering
  const {
    data: internshipJobsData,
    isLoading: isLoadingInternships,
    error: internshipError,
  } = useQuery({
    queryKey: ["internshipJobs", internshipJobsPage],
    queryFn: () => fetchInternshipJobs(internshipJobsPage),
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    refetchOnReconnect: true,
    staleTime: 0,
    gcTime: 60 * 1000,
    retry: 1,
    retryDelay: 1000,
    enabled: true, // Always fetch jobs
  });

  // Fetch remote jobs
  const {
    data: remoteJobsData,
    isLoading: isLoadingRemote,
    error: remoteError,
  } = useQuery({
    queryKey: ["remoteJobs", remoteJobsPage],
    queryFn: () => fetchRemoteJobs(remoteJobsPage, []),
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    refetchOnReconnect: true,
    staleTime: 0,
    gcTime: 60 * 1000,
    retry: 1,
    retryDelay: 1000,
    enabled: true, // Always fetch remote jobs
  });

  // Update all regular jobs when new data arrives - always replace since we only fetch page 1
  useEffect(() => {
    if (!jobsData) return;
    if (jobsData.jobs.length > 0) {
      // Always replace jobs since we're only fetching page 1 for latest jobs
      setAllRegularJobs(jobsData.jobs);
      setHasMoreRegularJobs(jobsData.hasMore);
      setIsLoadingMoreRegular(false);
    } else {
      setAllRegularJobs((prev) => (prev.length === 0 ? prev : []));
      setHasMoreRegularJobs(false);
    }
  }, [jobsData]);

  // Update all internship jobs when new data arrives - no filtering
  useEffect(() => {
    if (!internshipJobsData) return;
    if (internshipJobsData.jobs.length > 0) {
      if (internshipJobsPage === 1) {
        // First page - replace all jobs
        setAllInternshipJobs(internshipJobsData.jobs);
      } else {
        // Subsequent pages - append new jobs (avoid duplicates)
        setAllInternshipJobs((prev) => {
          const existingIds = new Set(prev.map((j) => j.id || j.job_id));
          const newJobs = internshipJobsData.jobs.filter(
            (j) => !existingIds.has(j.id || j.job_id),
          );
          return [...prev, ...newJobs];
        });
      }
      setHasMoreInternshipJobs(internshipJobsData.hasMore);
      setIsLoadingMoreInternship(false);
    } else if (internshipJobsPage === 1) {
      setAllInternshipJobs((prev) => (prev.length === 0 ? prev : []));
      setHasMoreInternshipJobs(false);
    }
  }, [internshipJobsData, internshipJobsPage]);

  // Update all remote jobs when new data arrives - no filtering
  useEffect(() => {
    if (!remoteJobsData) return;
    if (remoteJobsData.jobs.length > 0) {
      if (remoteJobsPage === 1) {
        // First page - replace all jobs
        setAllRemoteJobs(remoteJobsData.jobs);
      } else {
        // Subsequent pages - append new jobs (avoid duplicates)
        setAllRemoteJobs((prev) => {
          const existingIds = new Set(prev.map((j) => j.id || j.job_id));
          const newJobs = remoteJobsData.jobs.filter(
            (j) => !existingIds.has(j.id || j.job_id),
          );
          return [...prev, ...newJobs];
        });
      }
      setHasMoreRemoteJobs(remoteJobsData.hasMore);
      setIsLoadingMoreRemote(false);
    } else if (remoteJobsPage === 1) {
      setAllRemoteJobs((prev) => (prev.length === 0 ? prev : []));
      setHasMoreRemoteJobs(false);
    }
  }, [remoteJobsData, remoteJobsPage]);

  // Extract jobs from the responses
  const jobs = allRegularJobs;
  const internshipJobsRaw = allInternshipJobs;

  // Load more regular jobs
  const handleLoadMoreRegular = useCallback(() => {
    setIsLoadingMoreRegular(true);
    setRegularJobsPage((prev) => prev + 1);
  }, []);

  // Load more internship jobs
  const handleLoadMoreInternship = useCallback(() => {
    setIsLoadingMoreInternship(true);
    setInternshipJobsPage((prev) => prev + 1);
  }, []);

  // Load more remote jobs
  const handleLoadMoreRemote = useCallback(() => {
    setIsLoadingMoreRemote(true);
    setRemoteJobsPage((prev) => prev + 1);
  }, []);

  // Shared transformer: ApiJob[] -> Job[] (used for both latest and top matched)
  const transformApiJobsToJobList = React.useCallback(
    (apiJobs: ApiJob[]): Job[] => {
      if (!apiJobs || apiJobs.length === 0) return [];
      try {
        return (apiJobs || [])
          .map((job: ApiJob): Job | null => {
            // Handle nested company object if it exists
            const companyObj =
              job.company && typeof job.company === "object"
                ? (job.company as Record<string, unknown>)
                : null;

            // Extract fields with fallbacks for different API formats
            // Ensure jobId is always a string - accept id or job_id (APIs vary)
            const jobId = String(job.id || job.job_id || "");

            // Skip jobs without valid IDs - they can't be opened
            if (!jobId || jobId.trim() === "") {
              console.warn("Skipping job without valid ID:", job);
              return null;
            }

            const jobTitle = String(
              job.title || job.job_title || job.position || "Untitled Position",
            );
            const companyName = String(
              job.company_name ||
                (companyObj?.company_name &&
                typeof companyObj.company_name === "string"
                  ? companyObj.company_name
                  : null) ||
                (companyObj?.name && typeof companyObj.name === "string"
                  ? companyObj.name
                  : null) ||
                (job.companyName && typeof job.companyName === "string"
                  ? job.companyName
                  : null) ||
                (job.employer_name && typeof job.employer_name === "string"
                  ? job.employer_name
                  : null) ||
                (typeof job.company === "string" ? job.company : null) ||
                "Unknown Company",
            );
            const jobCity =
              job.job_city || job.city || (companyObj?.city as string) || "";
            const jobState =
              job.job_state || job.state || (companyObj?.state as string) || "";
            const jobCountry =
              job.job_country ||
              job.country ||
              (companyObj?.country as string) ||
              "";

            // Robust location extraction: handle strings, objects, arrays, and nested fields
            const getLocationStringFromJob = (
              j: Record<string, any>,
              co: Record<string, any> | null,
            ): string => {
              // Remote override
              if (j?.job_is_remote || j?.is_remote || j?.remote === true) {
                return "Remote";
              }

              const tryString = (v: any) =>
                v && typeof v === "string" && v.trim() ? v.trim() : null;

              const tryObjectName = (obj: any) => {
                if (!obj || typeof obj !== "object") return null;
                if (tryString(obj.display_name)) return obj.display_name;
                if (tryString(obj.name)) return obj.name;
                if (tryString(obj.location)) return obj.location;
                if (tryString(obj.address)) return obj.address;
                // Try common city/state/country combination
                const parts = [
                  obj.city || obj.town || obj.region || obj.state,
                  obj.country,
                ]
                  .filter(Boolean)
                  .map((s) => String(s));
                if (parts.length) return parts.join(", ");
                return null;
              };

              // locations array (some APIs return multiple locations)
              if (Array.isArray(j.locations) && j.locations.length > 0) {
                for (const loc of j.locations) {
                  const s = tryString(loc) || tryObjectName(loc);
                  if (s) return s;
                }
              }

              // Try common string fields first
              const candidates = [
                j.jobLocation,
                j.location,
                j.location_name,
                j.job_location,
                j.work_location,
                j.address,
              ];
              for (const c of candidates) {
                const s = tryString(c);
                if (s) return s;
              }

              // Try location object shapes
              const objLocation =
                tryObjectName(j.location) ||
                tryObjectName(j.locationData) ||
                tryObjectName(j.job_location) ||
                null;
              if (objLocation) return objLocation;

              // Company object location
              if (co) {
                const compLoc =
                  tryString(co.location) ||
                  tryString(co.address) ||
                  tryObjectName(co.location) ||
                  null;
                if (compLoc) return compLoc;
              }

              // Fallback to city/state/country fields
              const fallback = [jobCity, jobState, jobCountry]
                .filter(Boolean)
                .map((s) => String(s))
                .join(", ");
              if (fallback) return fallback;

              return "Location not specified";
            };

            const locationString = String(
              getLocationStringFromJob(job as Record<string, any>, companyObj),
            );
            const applyLink =
              job.apply_url ||
              job.job_apply_link ||
              job.apply_link ||
              job.url ||
              job.applyUrl ||
              job.jobUrl ||
              job.company_url ||
              (companyObj?.url as string) ||
              "";
            // Extract company logo - check all possible fields
            let companyLogo: string | undefined = undefined;

            // Prefer top-level `company_logo` if present (many APIs provide this)
            if (
              !companyLogo &&
              typeof job.company_logo === "string" &&
              job.company_logo.trim()
            ) {
              companyLogo = job.company_logo.trim();
            }

            // Helper function to validate and set logo URL
            const setLogoIfValid = (logoValue: unknown): boolean => {
              if (!logoValue) return false;

              // If array, try each item
              if (Array.isArray(logoValue)) {
                for (const v of logoValue) {
                  if (setLogoIfValid(v)) return true;
                }
                return false;
              }

              // If object, probe common fields
              if (typeof logoValue === "object") {
                const obj = logoValue as Record<string, any>;
                const candidates = [
                  obj.url,
                  obj.src,
                  obj.href,
                  obj.logo,
                  obj.image,
                  obj.path,
                  obj.file,
                  obj.thumbnail,
                ];
                for (const c of candidates) {
                  if (setLogoIfValid(c)) return true;
                }
                return false;
              }

              // Treat as string
              const logoUrl = String(logoValue).trim();
              if (!logoUrl) {
                if (process.env.NODE_ENV === "development")
                  console.debug("Logo candidate empty string, skipping");
                return false;
              }

              if (process.env.NODE_ENV === "development")
                console.debug("Trying logo candidate:", logoUrl);

              // Accept data URIs and blob URLs
              if (logoUrl.startsWith("data:") || logoUrl.startsWith("blob:")) {
                companyLogo = logoUrl;
                if (process.env.NODE_ENV === "development")
                  console.debug("Accepted data/blob logo for job", jobId);
                return true;
              }

              // Protocol-relative URLs
              if (logoUrl.startsWith("//")) {
                companyLogo = `https:${logoUrl}`;
                if (process.env.NODE_ENV === "development")
                  console.debug(
                    "Accepted protocol-relative logo for job",
                    jobId,
                    logoUrl,
                  );
                return true;
              }

              // Absolute http(s)
              if (
                logoUrl.startsWith("http://") ||
                logoUrl.startsWith("https://")
              ) {
                companyLogo = logoUrl;
                if (process.env.NODE_ENV === "development")
                  console.debug(
                    "Accepted http(s) logo for job",
                    jobId,
                    logoUrl,
                  );
                return true;
              }

              // Relative path - accept and leave resolution to browser/app
              if (
                logoUrl.startsWith("/") ||
                logoUrl.startsWith("./") ||
                logoUrl.startsWith("../")
              ) {
                companyLogo = logoUrl;
                if (process.env.NODE_ENV === "development")
                  console.debug(
                    "Accepted relative-path logo for job",
                    jobId,
                    logoUrl,
                  );
                return true;
              }

              if (process.env.NODE_ENV === "development")
                console.debug(
                  "Rejected logo candidate (unsupported format)",
                  logoUrl,
                );

              return false;
            };

            // Check root level fields first - prioritize company_logo field
            // Use Record type to access fields that might not be in the type definition
            const jobAny = job as Record<string, unknown>;

            // Debug: Log available logo fields in development
            if (process.env.NODE_ENV === "development" && !companyLogo) {
              const logoFields = Object.keys(jobAny).filter(
                (key) =>
                  key.toLowerCase().includes("logo") ||
                  key.toLowerCase().includes("company"),
              );
              if (logoFields.length > 0) {
                console.log(
                  "🔍 Checking logo fields for job:",
                  jobId,
                  logoFields,
                );
                logoFields.forEach((field) => {
                  console.log(`  - ${field}:`, jobAny[field]);
                });
              }
            }

            // Check company_logo first (most common field name)
            if (!companyLogo && jobAny.company_logo) {
              setLogoIfValid(jobAny.company_logo);
            }
            if (!companyLogo && job.company_logo) {
              setLogoIfValid(job.company_logo);
            }
            if (!companyLogo && jobAny.companyLogo) {
              setLogoIfValid(jobAny.companyLogo);
            }
            if (!companyLogo && job.companyLogo) {
              setLogoIfValid(job.companyLogo);
            }
            if (!companyLogo && jobAny.employer_logo) {
              setLogoIfValid(jobAny.employer_logo);
            }
            if (!companyLogo && job.employer_logo) {
              setLogoIfValid(job.employer_logo);
            }
            if (!companyLogo && jobAny.logo) {
              setLogoIfValid(jobAny.logo);
            }
            if (!companyLogo && job.logo) {
              setLogoIfValid(job.logo);
            }
            if (!companyLogo && jobAny.logo_url) {
              setLogoIfValid(jobAny.logo_url);
            }
            if (!companyLogo && job.logo_url) {
              setLogoIfValid(job.logo_url);
            }
            // Check additional possible field variations
            if (!companyLogo && jobAny.employerLogo) {
              setLogoIfValid(jobAny.employerLogo);
            }
            if (!companyLogo && jobAny.companyLogoUrl) {
              setLogoIfValid(jobAny.companyLogoUrl);
            }
            if (!companyLogo && jobAny.logoUrl) {
              setLogoIfValid(jobAny.logoUrl);
            }

            // Check nested company object
            if (!companyLogo && companyObj) {
              if (companyObj.logo) setLogoIfValid(companyObj.logo);
              if (!companyLogo && companyObj.logo_url)
                setLogoIfValid(companyObj.logo_url);
              if (!companyLogo && companyObj.company_logo)
                setLogoIfValid(companyObj.company_logo);
              if (!companyLogo && companyObj.employer_logo)
                setLogoIfValid(companyObj.employer_logo);
            }

            // Check employer object if it exists separately
            if (
              !companyLogo &&
              job.employer &&
              typeof job.employer === "object"
            ) {
              const employerObj = job.employer as Record<string, unknown>;
              if (employerObj.logo) setLogoIfValid(employerObj.logo);
              if (!companyLogo && employerObj.logo_url)
                setLogoIfValid(employerObj.logo_url);
              if (!companyLogo && employerObj.company_logo)
                setLogoIfValid(employerObj.company_logo);
              if (!companyLogo && employerObj.employer_logo)
                setLogoIfValid(employerObj.employer_logo);
            }

            const salary = formatJobSalaryDisplay(job);

            const employmentType = resolveJobEmploymentType(job);
            const workArrangement = resolveJobWorkArrangement(job);

            const match =
              user && userSkillsForMatch.length >= 0
                ? matchJobAsShownOnJobPost(
                    job as unknown as JobDetail,
                    userSkillsForMatch,
                    { experience },
                  )
                : null;

            return {
              id: jobId,
              title: jobTitle,
              company: companyName,
              company_name:
                (job as Record<string, any>).company_name ||
                (job as Record<string, any>).employer_name ||
                (typeof job.company === "string" ? job.company : undefined),
              location: locationString,
              url: applyLink,
              company_logo: companyLogo,
              is_saved: savedJobs?.includes(String(jobId)),
              salary,
              employment_type: employmentType,
              work_arrangement: workArrangement,
              matchPercentage: match?.overallPercent,
              experiencePercent: match?.expLevel.percent ?? null,
            };
          })
          .filter((job): job is Job => job !== null);
      } catch (error) {
        console.error("Error transforming jobs:", error);
        return [];
      }
    },
    [savedJobs, user, userSkillsForMatch, experience],
  );

  const transformedJobs = React.useMemo(
    () => transformApiJobsToJobList(jobs || []),
    [jobs, transformApiJobsToJobList],
  );

  const topMatchedJobs = useMemo(() => {
    const saved = savedJobs ?? [];
    const seen = new Set<number>();
    const ranked = [...(georgiaMatches.data ?? []), ...(worldwideMatches.data ?? [])]
      .filter((match) => {
        if (match.match_percent <= 0 || seen.has(match.id)) return false;
        seen.add(match.id);
        return true;
      })
      .sort((a, b) => b.match_percent - a.match_percent)
      .map((match) => matchToJobListItem(match, saved));
    return searchRecommendedJobs(ranked, recommendedSearch).slice(0, 3);
  }, [georgiaMatches.data, worldwideMatches.data, savedJobs, recommendedSearch]);

  // Transform internship jobs separately - same transformation logic as regular jobs
  const transformedInternshipJobs = React.useMemo(() => {
    if (!internshipJobsRaw || internshipJobsRaw.length === 0) {
      return [];
    }

    try {
      return (internshipJobsRaw || [])
        .map((job: ApiJob): Job | null => {
          // Use the same transformation logic as regular jobs
          // Handle nested company object if it exists
          const companyObj =
            job.company && typeof job.company === "object"
              ? (job.company as Record<string, unknown>)
              : null;

          // Extract fields with fallbacks for different API formats
          // Ensure jobId is always a string - use only id field (not job_id or external_job_id)
          const jobId = String(job.id || "");

          // Skip jobs without valid IDs - they can't be opened
          if (!jobId || jobId.trim() === "") {
            console.warn("Skipping internship job without valid ID:", job);
            return null;
          }

          const jobTitle =
            job.title || job.job_title || job.position || "Untitled Position";
          const companyName =
            job.company_name ||
            (companyObj?.company_name as string) ||
            (companyObj?.name as string) ||
            job.companyName ||
            job.employer_name ||
            (typeof job.company === "string" ? job.company : null) ||
            "Unknown Company";
          const jobCity =
            job.job_city || job.city || (companyObj?.city as string) || "";
          const jobState =
            job.job_state || job.state || (companyObj?.state as string) || "";
          const jobCountry =
            job.job_country ||
            job.country ||
            (companyObj?.country as string) ||
            "";
          const locationString = String(
            (job.jobLocation && typeof job.jobLocation === "string"
              ? job.jobLocation
              : null) ||
              (job.location && typeof job.location === "string"
                ? job.location
                : null) ||
              (companyObj?.location && typeof companyObj.location === "string"
                ? companyObj.location
                : null) ||
              [jobCity, jobState, jobCountry]
                .filter(Boolean)
                .map((s) => String(s))
                .join(", ") ||
              "Location not specified",
          );
          const applyLink =
            job.applyUrl ||
            job.jobUrl ||
            job.job_apply_link ||
            job.apply_link ||
            job.url ||
            job.apply_url ||
            job.company_url ||
            (companyObj?.url as string) ||
            "";

          // Extract company logo (same logic as regular jobs)
          let companyLogo: string | undefined = undefined;

          // Prefer top-level `company_logo` if present
          if (
            !companyLogo &&
            typeof job.company_logo === "string" &&
            job.company_logo.trim()
          ) {
            companyLogo = job.company_logo.trim();
          }

          // Prefer top-level `company_logo` if present
          if (
            !companyLogo &&
            typeof job.company_logo === "string" &&
            job.company_logo.trim()
          ) {
            companyLogo = job.company_logo.trim();
          }

          // Helper function to validate and set logo URL
          const setLogoIfValid = (logoValue: unknown): boolean => {
            if (!logoValue) return false;

            if (Array.isArray(logoValue)) {
              for (const v of logoValue) if (setLogoIfValid(v)) return true;
              return false;
            }

            if (typeof logoValue === "object") {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const obj = logoValue as Record<string, any>;
              const candidates = [
                obj.url,
                obj.src,
                obj.href,
                obj.logo,
                obj.image,
                obj.path,
                obj.file,
                obj.thumbnail,
              ];
              for (const c of candidates) if (setLogoIfValid(c)) return true;
              return false;
            }

            const logoUrl = String(logoValue).trim();
            if (!logoUrl) return false;

            if (logoUrl.startsWith("data:") || logoUrl.startsWith("blob:")) {
              companyLogo = logoUrl;
              return true;
            }
            if (logoUrl.startsWith("//")) {
              companyLogo = `https:${logoUrl}`;
              return true;
            }
            if (
              logoUrl.startsWith("http://") ||
              logoUrl.startsWith("https://")
            ) {
              companyLogo = logoUrl;
              return true;
            }
            if (
              logoUrl.startsWith("/") ||
              logoUrl.startsWith("./") ||
              logoUrl.startsWith("../")
            ) {
              companyLogo = logoUrl;
              return true;
            }

            return false;
          };

          // Check root level fields first (check all possible logo field names)
          if (!companyLogo && job.companyLogo) setLogoIfValid(job.companyLogo);
          if (!companyLogo && job.employer_logo)
            setLogoIfValid(job.employer_logo);
          if (!companyLogo && job.company_logo)
            setLogoIfValid(job.company_logo);
          if (!companyLogo && job.logo) setLogoIfValid(job.logo);
          if (!companyLogo && job.logo_url) setLogoIfValid(job.logo_url);
          // Check additional possible fields
          const jobAny = job as Record<string, unknown>;
          if (!companyLogo && jobAny.companyLogo)
            setLogoIfValid(jobAny.companyLogo);
          if (!companyLogo && jobAny.employerLogo)
            setLogoIfValid(jobAny.employerLogo);
          if (!companyLogo && jobAny.companyLogoUrl)
            setLogoIfValid(jobAny.companyLogoUrl);
          if (!companyLogo && jobAny.logoUrl) setLogoIfValid(jobAny.logoUrl);

          // Check nested company object
          if (!companyLogo && companyObj) {
            if (companyObj.logo) setLogoIfValid(companyObj.logo);
            if (!companyLogo && companyObj.logo_url)
              setLogoIfValid(companyObj.logo_url);
            if (!companyLogo && companyObj.company_logo)
              setLogoIfValid(companyObj.company_logo);
            if (!companyLogo && companyObj.employer_logo)
              setLogoIfValid(companyObj.employer_logo);
          }

          // Check employer object if it exists separately
          if (
            !companyLogo &&
            job.employer &&
            typeof job.employer === "object"
          ) {
            const employerObj = job.employer as Record<string, unknown>;
            if (employerObj.logo) setLogoIfValid(employerObj.logo);
            if (!companyLogo && employerObj.logo_url)
              setLogoIfValid(employerObj.logo_url);
            if (!companyLogo && employerObj.company_logo)
              setLogoIfValid(employerObj.company_logo);
            if (!companyLogo && employerObj.employer_logo)
              setLogoIfValid(employerObj.employer_logo);
          }

          const salary = formatJobSalaryDisplay(job);

          const employmentType = resolveJobEmploymentType(job);
          const workArrangement = resolveJobWorkArrangement(job);

          const match =
            user && userSkillsForMatch.length >= 0
              ? matchJobAsShownOnJobPost(
                  job as unknown as JobDetail,
                  userSkillsForMatch,
                  { experience },
                )
              : null;

          return {
            id: jobId,
            title: jobTitle,
            company: companyName,
            company_name:
              (job as Record<string, any>).company_name ||
              (job as Record<string, any>).employer_name ||
              (typeof job.company === "string" ? job.company : undefined),
            location: locationString,
            url: applyLink,
            company_logo: companyLogo,
            is_saved: savedJobs?.includes(String(jobId)),
            salary,
            employment_type: employmentType,
            work_arrangement: workArrangement,
            matchPercentage: match?.overallPercent,
            experiencePercent: match?.expLevel.percent ?? null,
          };
        })
        .filter((job): job is Job => job !== null);
    } catch (error) {
      console.error("Error transforming internship jobs:", error);
      return [];
    }
  }, [internshipJobsRaw, savedJobs, user, userSkillsForMatch, experience]);

  // All internship jobs - no filtering
  const internJobs = useMemo(() => {
    return transformedInternshipJobs; // Return all internship jobs
  }, [transformedInternshipJobs]);

  // Transform remote jobs separately - same transformation logic as regular jobs
  const transformedRemoteJobs = React.useMemo(() => {
    if (!allRemoteJobs || allRemoteJobs.length === 0) {
      return [];
    }

    try {
      return (allRemoteJobs || [])
        .map((job: ApiJob): Job | null => {
          // Use the same transformation logic as regular jobs
          // Handle nested company object if it exists
          const companyObj =
            job.company && typeof job.company === "object"
              ? (job.company as Record<string, unknown>)
              : null;

          // Extract fields with fallbacks for different API formats
          // Ensure jobId is always a string - use only id field (not job_id or external_job_id)
          const jobId = String(job.id || "");

          // Skip jobs without valid IDs - they can't be opened
          if (!jobId || jobId.trim() === "") {
            console.warn("Skipping remote job without valid ID:", job);
            return null;
          }

          const jobTitle =
            job.title || job.job_title || job.position || "Untitled Position";
          const companyName =
            job.company_name ||
            (companyObj?.company_name as string) ||
            (companyObj?.name as string) ||
            job.companyName ||
            job.employer_name ||
            (typeof job.company === "string" ? job.company : null) ||
            "Unknown Company";
          const jobCity =
            job.job_city || job.city || (companyObj?.city as string) || "";
          const jobState =
            job.job_state || job.state || (companyObj?.state as string) || "";
          const jobCountry =
            job.job_country ||
            job.country ||
            (companyObj?.country as string) ||
            "";
          const locationString = String(
            (job.jobLocation && typeof job.jobLocation === "string"
              ? job.jobLocation
              : null) ||
              (job.location && typeof job.location === "string"
                ? job.location
                : null) ||
              (companyObj?.location && typeof companyObj.location === "string"
                ? companyObj.location
                : null) ||
              [jobCity, jobState, jobCountry]
                .filter(Boolean)
                .map((s) => String(s))
                .join(", ") ||
              "Remote",
          );
          const applyLink =
            job.applyUrl ||
            job.jobUrl ||
            job.job_apply_link ||
            job.apply_link ||
            job.url ||
            job.apply_url ||
            job.company_url ||
            (companyObj?.url as string) ||
            "";

          // Extract company logo (same logic as regular jobs)
          let companyLogo: string | undefined = undefined;

          // Helper function to validate and set logo URL
          const setLogoIfValid = (logoValue: unknown): boolean => {
            if (!logoValue) return false;

            if (Array.isArray(logoValue)) {
              for (const v of logoValue) if (setLogoIfValid(v)) return true;
              return false;
            }

            if (typeof logoValue === "object") {
              const obj = logoValue as Record<string, any>;
              const candidates = [
                obj.url,
                obj.src,
                obj.href,
                obj.logo,
                obj.image,
                obj.path,
                obj.file,
                obj.thumbnail,
              ];
              for (const c of candidates) if (setLogoIfValid(c)) return true;
              return false;
            }

            const logoUrl = String(logoValue).trim();
            if (!logoUrl) return false;

            if (logoUrl.startsWith("data:") || logoUrl.startsWith("blob:")) {
              companyLogo = logoUrl;
              return true;
            }
            if (logoUrl.startsWith("//")) {
              companyLogo = `https:${logoUrl}`;
              return true;
            }
            if (
              logoUrl.startsWith("http://") ||
              logoUrl.startsWith("https://")
            ) {
              companyLogo = logoUrl;
              return true;
            }
            if (
              logoUrl.startsWith("/") ||
              logoUrl.startsWith("./") ||
              logoUrl.startsWith("../")
            ) {
              companyLogo = logoUrl;
              return true;
            }

            return false;
          };

          // Check root level fields first (check all possible logo field names)
          if (!companyLogo && job.companyLogo) setLogoIfValid(job.companyLogo);
          if (!companyLogo && job.employer_logo)
            setLogoIfValid(job.employer_logo);
          if (!companyLogo && job.company_logo)
            setLogoIfValid(job.company_logo);
          if (!companyLogo && job.logo) setLogoIfValid(job.logo);
          if (!companyLogo && job.logo_url) setLogoIfValid(job.logo_url);
          // Check additional possible fields
          const jobAny = job as Record<string, unknown>;
          if (!companyLogo && jobAny.companyLogo)
            setLogoIfValid(jobAny.companyLogo);
          if (!companyLogo && jobAny.employerLogo)
            setLogoIfValid(jobAny.employerLogo);
          if (!companyLogo && jobAny.companyLogoUrl)
            setLogoIfValid(jobAny.companyLogoUrl);
          if (!companyLogo && jobAny.logoUrl) setLogoIfValid(jobAny.logoUrl);

          // Check nested company object
          if (!companyLogo && companyObj) {
            if (companyObj.logo) setLogoIfValid(companyObj.logo);
            if (!companyLogo && companyObj.logo_url)
              setLogoIfValid(companyObj.logo_url);
            if (!companyLogo && companyObj.company_logo)
              setLogoIfValid(companyObj.company_logo);
            if (!companyLogo && companyObj.employer_logo)
              setLogoIfValid(companyObj.employer_logo);
          }

          // Check employer object if it exists separately
          if (
            !companyLogo &&
            job.employer &&
            typeof job.employer === "object"
          ) {
            const employerObj = job.employer as Record<string, unknown>;
            if (employerObj.logo) setLogoIfValid(employerObj.logo);
            if (!companyLogo && employerObj.logo_url)
              setLogoIfValid(employerObj.logo_url);
            if (!companyLogo && employerObj.company_logo)
              setLogoIfValid(employerObj.company_logo);
            if (!companyLogo && employerObj.employer_logo)
              setLogoIfValid(employerObj.employer_logo);
          }

          const salary = formatJobSalaryDisplay(job);

          const employmentType = resolveJobEmploymentType(job);
          const workArrangement = resolveJobWorkArrangement(job);

          const match =
            user && userSkillsForMatch.length >= 0
              ? matchJobAsShownOnJobPost(
                  job as unknown as JobDetail,
                  userSkillsForMatch,
                  { experience },
                )
              : null;

          return {
            id: jobId,
            title: jobTitle,
            company: companyName,
            company_name:
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (job as Record<string, any>).company_name ||
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (job as Record<string, any>).employer_name ||
              (typeof job.company === "string" ? job.company : undefined),
            location: locationString,
            url: applyLink,
            company_logo: companyLogo,
            is_saved: savedJobs?.includes(String(jobId)),
            salary,
            employment_type: employmentType,
            work_arrangement: workArrangement,
            matchPercentage: match?.overallPercent,
            experiencePercent: match?.expLevel.percent ?? null,
          };
        })
        .filter((job): job is Job => job !== null);
    } catch (error) {
      console.error("Error transforming remote jobs:", error);
      return [];
    }
  }, [allRemoteJobs, savedJobs, user, userSkillsForMatch, experience]);

  const remoteJobs = useMemo(() => {
    return takeTopExperienceScoredJobs(
      searchRecommendedJobs(transformedRemoteJobs, recommendedSearch),
      3,
      hasWorkExperience,
    );
  }, [transformedRemoteJobs, hasWorkExperience, recommendedSearch]);
  const remoteJobMatches = useJobMatchByIds(remoteJobs.map((job) => job.id));

  // Debug logging
  useEffect(() => {
    console.log(
      "🌐 Job API Endpoint: https://breneo-job-aggregator.up.railway.app/api/search",
    );
    console.log("📊 JobsPage State:", {
      isLoading,
      isLoadingInternships,
      isLoadingRemote,
      error: error?.message,
      internshipError: internshipError?.message,
      remoteError: remoteError?.message,
      jobsCount: jobs.length,
      internshipJobsRawCount: internshipJobsRaw.length,
      transformedJobsCount: transformedJobs.length,
      transformedInternshipJobsCount: transformedInternshipJobs.length,
      transformedRemoteJobsCount: transformedRemoteJobs.length,
      topMatchedJobsCount: topMatchedJobs.length,
      internJobsCount: internJobs.length,
      remoteJobsCount: remoteJobs.length,
      regularJobsPage,
      internshipJobsPage,
      remoteJobsPage,
      hasMoreRegularJobs,
      hasMoreInternshipJobs,
      hasMoreRemoteJobs,
      isLoadingMoreRegular,
      isLoadingMoreInternship,
      isLoadingMoreRemote,
    });
  }, [
    isLoading,
    isLoadingInternships,
    isLoadingRemote,
    error,
    internshipError,
    remoteError,
    jobs.length,
    internshipJobsRaw.length,
    transformedJobs.length,
    transformedInternshipJobs.length,
    transformedRemoteJobs.length,
    topMatchedJobs.length,
    internJobs.length,
    remoteJobs.length,
    regularJobsPage,
    internshipJobsPage,
    remoteJobsPage,
    hasMoreRegularJobs,
    hasMoreInternshipJobs,
    hasMoreRemoteJobs,
    isLoadingMoreRegular,
    isLoadingMoreInternship,
    isLoadingMoreRemote,
  ]);

  return (
    <>
      {(internshipError || remoteError || error) && (
        <div className="bg-red-50 text-red-700 p-4 rounded-md flex items-center gap-3 mb-6">
          <AlertCircle className="h-5 w-5" />
          <p>
            <strong>Error:</strong>{" "}
            {(error as Error)?.message ||
              (internshipError as Error)?.message ||
              (remoteError as Error)?.message}
          </p>
        </div>
      )}

      <div className="mb-4 flex min-h-10 items-center">
        <JobListHeading
          title={t.jobs.recommendedJobs}
          count={topMatchesLoading || (georgiaMatches.isError && worldwideMatches.isError)
            ? undefined
            : topMatchedJobs.length}
        />
      </div>
      {topMatchesLoading ? (
        <JobListSkeleton count={3} />
      ) : topMatchedJobs.length > 0 && (
        <JobList jobs={topMatchedJobs} />
      )}

      {!topMatchesLoading &&
        topMatchedJobs.length === 0 &&
        (!recommendedSearch || (!isLoadingRemote && remoteJobs.length === 0)) &&
        (georgiaMatches.isSuccess ||
          worldwideMatches.isSuccess ||
          georgiaMatches.isError ||
          worldwideMatches.isError) && (
          <section
            className="mb-10 rounded-3xl bg-white dark:bg-[#242424] px-6 py-8 text-center"
            aria-live="polite"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-breneo-blue/10 text-breneo-blue">
              <Briefcase className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              {georgiaMatches.isError || worldwideMatches.isError
                ? t.jobs.topMatchesUnavailable
                : recommendedSearch ? t.jobs.noJobs : t.jobs.topMatchesEmptyTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
              {recommendedSearch ? t.jobs.tryAdjustingFilters : t.jobs.topMatchesEmptyDescription}
            </p>
            <Button
              type="button"
              onClick={() => navigate({ search: searchParams.toString(), hash: "#all" })}
              className="mt-5 rounded-xl bg-breneo-blue text-white hover:bg-breneo-blue/90"
            >
              {t.jobs.browseAllJobs}
            </Button>
          </section>
        )}

      {/* Remote Jobs Section */}
      {!isLoadingRemote && remoteJobs.length > 0 && (
        <section className="mt-10">
          <div className="flex items-center gap-3 mb-4">
            <Globe className="h-6 w-6 text-breneo-blue" />
            <h2 className="text-lg font-bold">Remote Jobs</h2>
          </div>

          <JobList
            jobs={remoteJobs.map((job) => ({
              ...job,
              matchPercentage: matchPercentFor(remoteJobMatches.byId, job.id) ?? job.matchPercentage,
            }))}
          />
        </section>
      )}
    </>
  );
};

export default JobsPage;
