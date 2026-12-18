import React, { useState, useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { RadialProgress } from "@/components/ui/radial-progress";
import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from "@/components/ui/drawer";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, useTranslation } from "@/contexts/LanguageContext";
import { useMobile } from "@/hooks/use-mobile";
import {
  Bookmark,
  MoreVertical,
  ChevronRight,
  ChevronDown,
  Clock,
  ChevronLeft,
  GraduationCap,
  Award,
  Play,
  ClipboardCheck,
  Target,
  DollarSign,
  Tag,
  MapPin,
} from "@/components/icons";
import apiClient from "@/api/auth/apiClient";
import { API_ENDPOINTS } from "@/api/auth/endpoints";
import type { ApiJobMatch } from "@/api/jobs/jobMatchesApi";
import { useJobMatchList } from "@/hooks/useBackendJobMatches";
import { formatJobSalaryDisplay } from "@/utils/jobSalaryFormat";
import {
  resolveJobEmploymentType,
  resolveJobWorkArrangement,
} from "@/utils/jobEmploymentDisplay";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  DashboardAnalytics,
  type ApplicationStats,
  type DailyPickJob,
} from "@/components/home/DashboardAnalytics";
import { DashboardProfileWelcome } from "@/components/home/DashboardProfileWelcome";
import {
  MY_APPLICATIONS_QUERY_KEY,
  useMyApplications,
  useMySavedApplications,
} from "@/hooks/useMyApplications";
import { useMyCvViews } from "@/hooks/useMyCvViews";
import {
  jobIdFromApplication,
  toggleSavedJob,
} from "@/api/jobs/jobApplicationsApi";
import { useNeedsProfileForMatching } from "@/hooks/useNeedsProfileForMatching";
import { JobListingMetaBadges } from "@/components/jobs/JobListingMetaBadges";
import { createAcademySlug } from "@/utils/academyUtils";

const HOME_MATCH_LIMIT = 9;

// Function to calculate course match score based on user skills
const calculateCourseMatchScore = (
  course: Course,
  userSkills: string[],
): number => {
  // If no user skills, return base score
  if (!userSkills || userSkills.length === 0) {
    return 0.5; // Neutral score when no skills available
  }

  // If course has no required skills, return low score
  if (!course.required_skills || course.required_skills.length === 0) {
    return 0.3; // Lower score for courses without skill requirements
  }

  // Normalize skills for comparison
  const normalizeSkill = (skill: string) =>
    skill.toLowerCase().trim().replace(/\s+/g, " ");

  const normalizedUserSkills = userSkills.map(normalizeSkill);
  const normalizedCourseSkills = course.required_skills.map(normalizeSkill);

  // Count matching skills
  let matchCount = 0;
  normalizedCourseSkills.forEach((courseSkill) => {
    normalizedUserSkills.forEach((userSkill) => {
      // Exact match - highest score
      if (userSkill === courseSkill) {
        matchCount += 2;
      }
      // Partial match - medium score
      else if (
        courseSkill.includes(userSkill) ||
        userSkill.includes(courseSkill)
      ) {
        matchCount += 1;
      }
    });
  });

  // Calculate match score: (matches / total course skills) * (matches / total user skills)
  // This gives higher scores to courses that match more of the user's skills
  const score =
    matchCount > 0
      ? (matchCount / normalizedCourseSkills.length) *
        (matchCount / normalizedUserSkills.length) *
        10
      : 0.1;

  return score;
};

// Transformed Job for UI
interface Job {
  id: string;
  title: string;
  company: string | { name?: string } | null;
  company_name?: string;
  location: string;
  date: string;
  logo?: string;
  company_logo?: string;
  salary?: string;
  employment_type?: string;
  work_arrangement?: string;
  is_saved: boolean;
  matchPercentage?: number;
}

interface Course {
  id: string;
  title: string;
  provider: string;
  academyId?: string;
  category: string;
  level: string;
  duration: string;
  image: string;
  academyLogo?: string;
  is_saved?: boolean;
  required_skills?: string[];
  match?: number;
}

interface UserProfileResponse {
  saved_jobs?: unknown[];
  saved_courses?: unknown[];
}

const normalizeHomeCourseCoverUrl = (
  cover: unknown,
  lecturer: unknown,
): string => {
  const raw =
    (typeof cover === "string" && cover.trim() !== "" && cover) ||
    (typeof lecturer === "string" && lecturer.trim() !== "" && lecturer) ||
    "";
  if (!raw) return "/lovable-uploads/no_photo.png";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("/")) return raw;
  return `/${raw}`;
};

const mapApiCourseToHomeCourse = (course: Record<string, unknown>): Course => {
  const id = course.id != null ? String(course.id) : "";
  const requiredSkills = Array.isArray(course.required_skills)
    ? (course.required_skills as unknown[]).map((s) => String(s))
    : [];
  const academyLogo =
    course.academy_logo_url ??
    course.academy_logo ??
    course.academy_profile_photo_url ??
    course.academy_profile_image ??
    course.logo_url ??
    course.profile_image;

  return {
    id,
    title: String(course.title ?? ""),
    provider: String(course.academy_name ?? ""),
    academyId:
      course.academy_id != null ? String(course.academy_id) : undefined,
    category: String(course.language ?? course.location ?? ""),
    level: String(course.level ?? ""),
    duration: String(course.total_duration ?? ""),
    image: normalizeHomeCourseCoverUrl(
      course.cover_image_url,
      course.lecturer_photo_url,
    ),
    academyLogo:
      typeof academyLogo === "string" && academyLogo.trim()
        ? normalizeHomeCourseCoverUrl(academyLogo, "")
        : undefined,
    required_skills: requiredSkills,
  };
};

const formatHomeJobDate = (postedAt: string | null): string => {
  const parsed = postedAt ? new Date(postedAt) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const matchToHomeJob = (match: ApiJobMatch, savedJobIds: string[]): Job => {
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
    date: formatHomeJobDate(match.posted_at),
    logo,
    company_logo: logo,
    salary: formatJobSalaryDisplay(card),
    employment_type: resolveJobEmploymentType(card),
    work_arrangement: resolveJobWorkArrangement(card),
    is_saved: savedJobIds.includes(String(match.id)),
    matchPercentage: match.match_percent,
  };
};

const dashboardCarouselNavButtonClass = cn(
  "h-8 w-8 border-0 backdrop-blur-sm",
  "bg-white/75 hover:bg-white/90 text-gray-700",
  "dark:bg-[#3A3A3A]/75 dark:hover:bg-[#3A3A3A]/90 dark:text-white",
  "[&_svg]:text-current",
);

const UserHome = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isMobile = useMobile();
  const t = useTranslation();
  const { language } = useLanguage();
  const [userTopSkills, setUserTopSkills] = useState<string[]>([]);
  const [userHardSkills, setUserHardSkills] = useState<string[]>([]); // Only tech/hard skills
  const [userFinalRole, setUserFinalRole] = useState<string>("");
  const [loadingSkills, setLoadingSkills] = useState(true);
  const georgiaJobsScrollRef = useRef<HTMLDivElement>(null);
  const jobsSectionRef = useRef<HTMLDivElement>(null);
  const jobsScrollRef = useRef<HTMLDivElement>(null);
  const coursesScrollRef = useRef<HTMLDivElement>(null);
  const extractSavedIds = (items: unknown, idKeys: string[]): string[] => {
    if (!Array.isArray(items)) return [];
    return items
      .map((item: unknown) => {
        if (typeof item === "string" || typeof item === "number") {
          return String(item);
        }
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          for (const key of idKeys) {
            const value = obj[key];
            if (typeof value === "string" || typeof value === "number") {
              return String(value);
            }
          }
        }
        return null;
      })
      .filter((id): id is string => id !== null);
  };

  const { isCheckingProfile, showProfileWelcome } = useNeedsProfileForMatching(
    user?.id,
  );
  const showMatchedJobs = !!user && !isCheckingProfile && !showProfileWelcome;

  useEffect(() => {
    const mainEl = document.querySelector<HTMLElement>("[data-dashboard-main]");
    if (!mainEl) return;
    const classes = ["snap-y", "snap-mandatory", "scroll-smooth", "md:snap-none"];
    mainEl.classList.add(...classes);
    return () => {
      mainEl.classList.remove(...classes);
    };
  }, []);

  // Fetch user's top skills from skill test results
  useEffect(() => {
    const fetchUserSkills = async () => {
      if (!user) {
        setLoadingSkills(false);
        return;
      }

      try {
        setLoadingSkills(true);

        // Method 1: Try Django backend skill test results API (same as ProfilePage)
        try {
          const response = await apiClient.get(
            `/api/skilltest/results/?user=${user.id}`,
          );
          // console.log(
          //   // "🔍 Checking Django API skill test results:",
          //   response.data
          // );

          let skillTestData = null;
          if (Array.isArray(response.data) && response.data.length > 0) {
            skillTestData = response.data[0];
          } else if (response.data && typeof response.data === "object") {
            skillTestData = response.data;
          }

          if (
            skillTestData &&
            (skillTestData.final_role || skillTestData.skills_json)
          ) {
            if (
              typeof skillTestData.final_role === "string" &&
              skillTestData.final_role.trim()
            ) {
              setUserFinalRole(skillTestData.final_role.trim());
            }
            // Extract skills from skills_json
            const skillsJson = skillTestData.skills_json || {};
            const techSkills = Object.keys(skillsJson.tech || {});
            const softSkills = Object.keys(skillsJson.soft || {});
            const allSkills = [...techSkills, ...softSkills];
            setUserTopSkills(allSkills);
            setUserHardSkills(techSkills); // Store only hard/tech skills
            setLoadingSkills(false);
            return;
          }
        } catch (apiError) {
          // console.log(
          //   "Django API endpoint not available, trying other methods..."
          // );
        }

        // Method 2: Try user skills API endpoint
        try {
          const response = await apiClient.get(`/api/user/${user.id}/skills`);
          if (response.data && response.data.skills) {
            const topSkills = response.data.skills.slice(0, 5);
            setUserTopSkills(topSkills);
            // Assume all skills from this endpoint are tech skills
            setUserHardSkills(topSkills);
            setLoadingSkills(false);
            return;
          }
        } catch (apiError) {
          // console.log(
          //   "User skills API endpoint not available, trying Supabase..."
          // );
        }

      } catch (error) {
        console.error("Error fetching user skills:", error);
      } finally {
        setLoadingSkills(false);
      }
    };

    fetchUserSkills();
  }, [user]);

  // Fetch profile once and derive saved IDs to avoid duplicate initial requests.
  const { data: profileData } = useQuery<UserProfileResponse>({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return {};
      try {
        const profileResponse = await apiClient.get(API_ENDPOINTS.AUTH.PROFILE);
        return (profileResponse.data || {}) as UserProfileResponse;
      } catch (error) {
        console.error("Error fetching profile data:", error);
        return {};
      }
    },
    enabled: !!user,
  });

  const { data: savedApplications = [] } = useMySavedApplications(!!user);
  const savedJobs = useMemo(
    () => savedApplications.map((item) => String(item.job_id ?? item.jobId ?? "")),
    [savedApplications],
  );

  const savedCourseIds = useMemo(
    () =>
      extractSavedIds(profileData?.saved_courses, [
        "id",
        "course_id",
        "courseId",
      ]),
    [profileData],
  );

  const {
    data: georgianJobs = [],
    isLoading: georgianJobsLoading,
    error: georgianJobsError,
  } = useJobMatchList("georgia", HOME_MATCH_LIMIT, showMatchedJobs);

  const {
    data: worldwideJobs = [],
    isLoading: worldwideJobsLoading,
    error: worldwideJobsError,
  } = useJobMatchList("worldwide", HOME_MATCH_LIMIT, showMatchedJobs);

  useEffect(() => {
    if (georgianJobsError) {
      console.error("Error fetching Georgian jobs:", georgianJobsError);
    }
  }, [georgianJobsError]);

  useEffect(() => {
    if (worldwideJobsError) {
      console.error("Error fetching worldwide jobs:", worldwideJobsError);
    }
  }, [worldwideJobsError]);

  const saveJobMutation = useMutation({
    mutationFn: async (job: Job) => {
      if (!user) throw new Error("User not logged in");
      if (!job.id) throw new Error("Job ID is required");

      return toggleSavedJob(String(job.id), job.is_saved);
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: MY_APPLICATIONS_QUERY_KEY });
      toast.success(variables.is_saved ? "Job Unsaved" : "Job Saved");
    },
    onError: (error: Error) => {
      console.error("Error saving job:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to save job";
      toast.error(errorMessage);
    },
  });

  // Fetch courses
  const { data: courses = [], isLoading: coursesLoading } = useQuery({
    queryKey: ["home-courses"],
    queryFn: async () => {
      try {
        const response = await fetch(
          "https://web-production-80ed8.up.railway.app/api/courses/",
        );
        if (!response.ok) {
          throw new Error(response.statusText);
        }
        const data: unknown = await response.json();
        const list = Array.isArray(data) ? data : [];
        return list.map((c) =>
          mapApiCourseToHomeCourse(c as Record<string, unknown>),
        );
      } catch (error) {
        console.error("Error fetching courses:", error);
        return [];
      }
    },
    enabled: showMatchedJobs && !loadingSkills,
  });

  const { data: homeAcademyProfiles = {} } = useQuery<Record<string, { name?: string; logo?: string }>>({
    queryKey: ["home-academy-profiles", courses.map((course) => course.academyId).filter(Boolean).sort().join(",")],
    queryFn: async () => {
      const academyIds = [...new Set(courses.map((course) => course.academyId).filter((id): id is string => Boolean(id)))];
      const profiles = await Promise.all(
        academyIds.map(async (id) => {
          try {
            const response = await apiClient.get(`/api/academy/${id}/`);
            const data = (response.data?.profile_data || response.data || {}) as Record<string, unknown>;
            const stringField = (...keys: string[]) => {
              for (const key of keys) {
                const value = data[key];
                if (typeof value === "string" && value.trim()) return value.trim();
              }
              return undefined;
            };
            return [id, {
              name: stringField("academy_name", "name"),
              logo: stringField("profile_photo_url", "profilePhotoUrl", "profile_image_url", "logo_url", "logoUrl", "logo", "image"),
            }] as const;
          } catch {
            return [id, {}] as const;
          }
        }),
      );
      return Object.fromEntries(profiles);
    },
    enabled: courses.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Filter and sort courses based on user skills
  const filteredCourses: Course[] = useMemo(() => {
    if (!courses || courses.length === 0) {
      return [];
    }

    // If user has no skills, show all courses (sorted by created_at)
    if (!userTopSkills || userTopSkills.length === 0) {
      return courses.map((course) => ({
        ...course,
        match: 0.5, // Neutral match score
      }));
    }

    // Calculate match scores for each course
    const coursesWithScores = courses.map((course) => ({
      ...course,
      match: calculateCourseMatchScore(course, userTopSkills),
    }));

    // Sort by match score (highest first), then by created_at (newest first)
    coursesWithScores.sort((a, b) => {
      // First sort by match score
      if (Math.abs((a.match || 0) - (b.match || 0)) > 0.1) {
        return (b.match || 0) - (a.match || 0);
      }
      // If scores are similar, prioritize courses with required_skills
      const aHasSkills = a.required_skills && a.required_skills.length > 0;
      const bHasSkills = b.required_skills && b.required_skills.length > 0;
      if (aHasSkills && !bHasSkills) return -1;
      if (!aHasSkills && bHasSkills) return 1;
      // Finally, sort by created_at (newest first)
      return 0;
    });

    // Return top courses (prioritize those with matches, but show some variety)
    // Show courses with match score > 0.1 first, then fill with others
    const matchedCourses = coursesWithScores.filter(
      (c) => (c.match || 0) > 0.1,
    );
    const otherCourses = coursesWithScores.filter((c) => (c.match || 0) <= 0.1);

    // Combine: matched courses first, then others (up to 20 total)
    return [...matchedCourses, ...otherCourses].slice(0, 20);
  }, [courses, userTopSkills]);

  // Save/unsave course mutation
  const saveCourseMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user?.id) {
        throw new Error("Please log in to save courses.");
      }

      await apiClient.post(`/api/save-course/${id}/`);
    },
    onError: (error) => {
      console.error("Error updating saved courses:", error);
      toast.error("Failed to update saved courses. Please try again.");
    },
    onSuccess: (_, id) => {
      const wasSaved = savedCourseIds.includes(String(id));
      queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["home-courses"] });
      toast.success(
        wasSaved
          ? "Removed from saved courses."
          : "Course saved to your profile.",
      );
    },
  });

  const { transformedGeorgianJobs, transformedWorldwideJobs } = useMemo(() => {
    const savedIds = savedJobs ?? [];
    return {
      transformedGeorgianJobs: georgianJobs.map((match) =>
        matchToHomeJob(match, savedIds),
      ),
      transformedWorldwideJobs: worldwideJobs.map((match) =>
        matchToHomeJob(match, savedIds),
      ),
    };
  }, [georgianJobs, worldwideJobs, savedJobs]);

  const { data: myApplicationsData, isLoading: applicationsLoading } =
    useMyApplications(!!user);
  const { data: myCvViews = [], isLoading: cvViewsLoading } =
    useMyCvViews(!!user);

  const applicationStats: ApplicationStats = useMemo(() => {
    const apps = myApplicationsData?.applications ?? [];
    return {
      applied: apps.filter((app) => app.status === "applied").length,
      inReview: apps.filter((app) => app.status === "in_review").length,
      interviews: apps.filter((app) => app.status === "interview").length,
    };
  }, [myApplicationsData]);

  const profileViewsCount = useMemo(() => {
    const seenJobIds = new Set<string>();
    let total = 0;

    for (const view of myCvViews) {
      const jobId = view.job_id != null ? String(view.job_id).trim() : "";
      if (jobId) seenJobIds.add(jobId);
      const count =
        typeof view.view_count === "number" && view.view_count > 0
          ? view.view_count
          : 1;
      total += count;
    }

    for (const app of myApplicationsData?.applications ?? []) {
      if (app.employer_viewed_cv !== true) continue;
      const jobId = jobIdFromApplication(app);
      if (!jobId || seenJobIds.has(jobId)) continue;
      seenJobIds.add(jobId);
      const count =
        typeof app.employer_cv_view_count === "number" &&
        app.employer_cv_view_count > 0
          ? app.employer_cv_view_count
          : 1;
      total += count;
    }

    return total;
  }, [myApplicationsData?.applications, myCvViews]);

  const dailyPickJob: DailyPickJob | null = useMemo(() => {
    const candidates = [
      ...transformedGeorgianJobs,
      ...transformedWorldwideJobs,
    ];
    if (candidates.length === 0) return null;
    const best = candidates.reduce((top, job) =>
      (job.matchPercentage ?? 0) > (top.matchPercentage ?? 0) ? job : top,
    );
    return {
      id: best.id,
      title: best.title,
      company:
        best.company_name ||
        (typeof best.company === "string"
          ? best.company
          : best.company?.name || "Company"),
      location: best.location,
      logo: best.company_logo,
      matchPercentage: best.matchPercentage,
    };
  }, [transformedGeorgianJobs, transformedWorldwideJobs]);

  const scrollGeorgiaJobs = (direction: "left" | "right") => {
    if (georgiaJobsScrollRef.current) {
      const scrollAmount = 400;
      const scrollPosition =
        direction === "left"
          ? georgiaJobsScrollRef.current.scrollLeft - scrollAmount
          : georgiaJobsScrollRef.current.scrollLeft + scrollAmount;

      georgiaJobsScrollRef.current.scrollTo({
        left: scrollPosition,
        behavior: "smooth",
      });
    }
  };

  // Scroll functions for jobs
  const scrollJobs = (direction: "left" | "right") => {
    if (jobsScrollRef.current) {
      const scrollAmount = 400; // Scroll by approximately one card width + gap
      const scrollPosition =
        direction === "left"
          ? jobsScrollRef.current.scrollLeft - scrollAmount
          : jobsScrollRef.current.scrollLeft + scrollAmount;

      jobsScrollRef.current.scrollTo({
        left: scrollPosition,
        behavior: "smooth",
      });
    }
  };

  // Scroll functions for courses
  const scrollCourses = (direction: "left" | "right") => {
    if (coursesScrollRef.current) {
      const scrollAmount = 400;
      const scrollPosition =
        direction === "left"
          ? coursesScrollRef.current.scrollLeft - scrollAmount
          : coursesScrollRef.current.scrollLeft + scrollAmount;

      coursesScrollRef.current.scrollTo({
        left: scrollPosition,
        behavior: "smooth",
      });
    }
  };

  const jobsSkeletonRow = (
    <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
      {[...Array(3)].map((_, i) => (
        <Card
          key={i}
          className="relative flex-shrink-0 snap-start w-[calc((100%-2rem)/3)] min-w-[280px]"
        >
          <CardContent className="p-4">
            <Skeleton className="h-4 w-20 mb-2" />
            <Skeleton className="h-6 w-3/4 mb-4" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
      ))}
    </div>
  );

  const jobsErrorCard = (
    <Card>
      <CardContent className="p-6 text-center">
        <p className="text-gray-500 mb-2">Unable to load jobs at the moment.</p>
        <p className="text-sm text-gray-400">Please try again later.</p>
      </CardContent>
    </Card>
  );

  const renderJobCardsContent = (jobRows: Job[]) =>
    jobRows.map((job) => (
      <Card
        key={job.id}
        className="group flex h-full max-md:h-[300px] flex-col self-stretch transition-all duration-200 overflow-hidden rounded-3xl flex-shrink-0 snap-start cursor-pointer w-[calc((100%-2rem)/3)] min-w-[280px] hover:shadow-soft"
        onClick={() => {
          if (!job.id || String(job.id).trim() === "") return;
          const encodedId = encodeURIComponent(String(job.id));
          navigate(`/jobs/${encodedId}`);
        }}
      >
        <CardContent className="flex h-full flex-1 flex-col px-5 pt-5 pb-4">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-start gap-3 mb-3 min-h-10">
              <CompanyLogo
                src={job.company_logo}
                companyName={
                  job.company_name ||
                  (typeof job.company === "string"
                    ? job.company
                    : job.company?.name || "Company")
                }
                className="h-10 w-10 rounded-md"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-sm truncate">
                  {job.company_name ||
                    (typeof job.company === "string"
                      ? job.company
                      : job.company?.name || "Company")}
                </h3>
                <p className="mt-0.5 text-xs text-gray-500 truncate">
                  {job.location}
                </p>
              </div>
            </div>

            <h4 className="font-bold text-base mb-2 line-clamp-2 leading-6 min-h-[3rem]">
              {job.title}
            </h4>

            <div className="min-h-[1.75rem] max-md:min-h-[4.5rem]">
              <JobListingMetaBadges
                employmentType={job.employment_type}
                workArrangement={job.work_arrangement}
                salary={job.salary}
              />
            </div>
          </div>

          <div className="mt-auto flex shrink-0 items-center justify-between gap-4 pt-7">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <RadialProgress
                value={job.matchPercentage ?? 0}
                size={44}
                strokeWidth={5}
                showLabel={false}
                percentageTextSize="sm"
                className="shrink-0 text-breneo-blue"
              />
              <span className="line-clamp-2 text-xs font-semibold text-gray-700">
                {job.matchPercentage != null
                  ? (() => {
                      const p = job.matchPercentage!;
                      const key =
                        p >= 95
                          ? "excellentMatch"
                          : p >= 85
                            ? "bestMatch"
                            : p >= 70
                              ? "goodMatch"
                              : p >= 50
                                ? "fairMatch"
                                : "badMatch";
                      return t.jobMatch[key];
                    })()
                  : ""}
              </span>
            </div>
            <Button
              variant="secondary"
              size="icon"
              onClick={(e) => {
                e.stopPropagation();
                saveJobMutation.mutate(job);
              }}
              aria-label={job.is_saved ? "Unsave job" : "Save job"}
              className={cn(
                "h-10 w-10 shrink-0",
                "bg-[#E6E7EB] hover:bg-[#E6E7EB]/90 dark:bg-[#3A3A3A] dark:hover:bg-[#4A4A4A]",
                job.is_saved
                  ? "text-breneo-blue bg-breneo-blue/10 hover:bg-breneo-blue/15 dark:bg-breneo-blue/20 dark:hover:bg-breneo-blue/30"
                  : "text-black dark:text-white",
              )}
            >
              <Bookmark
                className={cn(
                  "h-4 w-4 transition-colors",
                  job.is_saved
                    ? "text-breneo-blue fill-breneo-blue animate-heart-pop"
                    : "text-black dark:text-white",
                )}
              />
            </Button>
          </div>
        </CardContent>
      </Card>
    ));

  const renderJobsCarouselSection = ({
    title,
    jobs,
    isLoading,
    error,
    emptyMessage,
    scrollRef,
    onScroll,
    scrollLabel,
  }: {
    title: string;
    jobs: Job[];
    isLoading: boolean;
    error: unknown;
    emptyMessage: string;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    onScroll: (direction: "left" | "right") => void;
    scrollLabel: string;
  }) => (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-900 mb-1">{title}</h2>
        {!isLoading && !error && jobs.length > 0 && (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              className={dashboardCarouselNavButtonClass}
              onClick={() => onScroll("left")}
              aria-label={`Scroll ${scrollLabel} left`}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              className={dashboardCarouselNavButtonClass}
              onClick={() => onScroll("right")}
              aria-label={`Scroll ${scrollLabel} right`}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        jobsSkeletonRow
      ) : error ? (
        jobsErrorCard
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-gray-500">{emptyMessage}</p>
          </CardContent>
        </Card>
      ) : (
        <div
          ref={scrollRef}
          className="flex items-stretch gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory -mx-2 px-2 max-md:[&>*]:h-[300px]"
        >
          {renderJobCardsContent(jobs)}
        </div>
      )}
    </div>
  );

  // Debug logging
  // console.log("🏠 UserHome render:", {
  //   user: !!user,
  //   userId: user?.id,
  //   loadingSkills,
  //   jobsCount: displayJobs.length,
  //   coursesCount: courses.length,
  // });

  // Show loading state if auth is still loading
  if (authLoading) {
    return (
      <DashboardLayout>
        <div className="max-w-7xl mx-auto pt-2 pb-20 md:pb-6 px-2 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-breneo-blue mx-auto"></div>
              <p className="mt-2 text-gray-600">Loading dashboard...</p>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // If user is not available, show a message (shouldn't happen due to ProtectedRoute, but safety check)
  if (!user) {
    return (
      <DashboardLayout>
        <div className="max-w-7xl mx-auto pt-2 pb-20 md:pb-6 px-2 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <p className="text-gray-600">
                Please wait while we load your dashboard...
              </p>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (showProfileWelcome) {
    return (
      <DashboardLayout containMainScroll={false}>
        <DashboardProfileWelcome />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="relative isolate flex min-h-[calc(100dvh-9rem)] snap-start snap-always scroll-mt-[68px] flex-col pt-6 md:-mt-6 md:block md:min-h-0">
        {/* Soft airy sky/blue mesh gradient with wavy bottom fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-2 top-0 bottom-0 -z-10 overflow-hidden bg-[radial-gradient(ellipse_90%_75%_at_12%_35%,rgba(125,232,255,0.32)_0%,transparent_78%),radial-gradient(ellipse_95%_80%_at_50%_42%,rgba(123,156,255,0.28)_0%,transparent_80%),radial-gradient(ellipse_90%_75%_at_88%_35%,rgba(130,196,255,0.3)_0%,transparent_78%),radial-gradient(ellipse_48%_32%_at_18%_82%,rgba(125,232,255,0.24)_0%,transparent_75%),radial-gradient(ellipse_52%_36%_at_52%_92%,rgba(123,156,255,0.22)_0%,transparent_75%),radial-gradient(ellipse_48%_30%_at_84%_80%,rgba(130,196,255,0.24)_0%,transparent_75%),linear-gradient(180deg,transparent_0%,rgba(147,197,253,0.14)_22%,rgba(191,219,254,0.08)_72%,transparent_100%)] [mask-image:linear-gradient(180deg,transparent_0%,black_14%,black_84%,transparent_100%)] md:-inset-x-6 md:bg-[radial-gradient(ellipse_55%_65%_at_12%_28%,rgba(125,232,255,0.28)_0%,transparent_72%),radial-gradient(ellipse_60%_70%_at_50%_30%,rgba(123,156,255,0.24)_0%,transparent_72%),radial-gradient(ellipse_50%_65%_at_88%_28%,rgba(130,196,255,0.25)_0%,transparent_72%),radial-gradient(ellipse_36%_30%_at_22%_82%,rgba(125,232,255,0.2)_0%,transparent_74%),radial-gradient(ellipse_40%_34%_at_52%_92%,rgba(123,156,255,0.18)_0%,transparent_74%),radial-gradient(ellipse_36%_28%_at_80%_80%,rgba(130,196,255,0.2)_0%,transparent_74%),linear-gradient(180deg,transparent_0%,rgba(147,197,253,0.14)_25%,rgba(191,219,254,0.07)_65%,transparent_100%)] md:[mask-image:linear-gradient(180deg,transparent_0%,black_24%,black_78%,transparent_100%),linear-gradient(90deg,transparent_0%,black_18%,black_82%,transparent_100%)] md:[mask-composite:intersect] md:[-webkit-mask-composite:source-in] dark:bg-[radial-gradient(ellipse_90%_75%_at_12%_35%,rgba(46,185,209,0.16)_0%,transparent_78%),radial-gradient(ellipse_95%_80%_at_50%_42%,rgba(93,120,255,0.2)_0%,transparent_80%),radial-gradient(ellipse_90%_75%_at_88%_35%,rgba(56,189,248,0.15)_0%,transparent_78%),radial-gradient(ellipse_48%_32%_at_18%_82%,rgba(46,185,209,0.14)_0%,transparent_75%),radial-gradient(ellipse_52%_36%_at_52%_92%,rgba(93,120,255,0.14)_0%,transparent_75%),radial-gradient(ellipse_48%_30%_at_84%_80%,rgba(56,189,248,0.14)_0%,transparent_75%),linear-gradient(180deg,transparent_0%,rgba(93,120,255,0.1)_22%,rgba(46,185,209,0.05)_72%,transparent_100%)] md:dark:bg-[radial-gradient(ellipse_55%_65%_at_12%_28%,rgba(46,185,209,0.12)_0%,transparent_72%),radial-gradient(ellipse_60%_70%_at_50%_30%,rgba(93,120,255,0.15)_0%,transparent_72%),radial-gradient(ellipse_50%_65%_at_88%_28%,rgba(56,189,248,0.11)_0%,transparent_72%),radial-gradient(ellipse_36%_30%_at_22%_82%,rgba(46,185,209,0.1)_0%,transparent_74%),radial-gradient(ellipse_40%_34%_at_52%_92%,rgba(93,120,255,0.1)_0%,transparent_74%),radial-gradient(ellipse_36%_28%_at_80%_80%,rgba(56,189,248,0.1)_0%,transparent_74%),linear-gradient(180deg,transparent_0%,rgba(93,120,255,0.08)_25%,rgba(46,185,209,0.03)_65%,transparent_100%)]"
        />

        {/* Mobile Welcome Message */}
        {isMobile && !isCheckingProfile && !showProfileWelcome && (
          <div className="mt-3 mb-3 px-3 md:hidden">
            <h1 className="text-lg font-semibold text-foreground sm:text-xl">
              {t.auth.welcome},{" "}
              <span className="font-bold">
                {user?.first_name || user?.email?.split("@")[0] || "User"}
              </span>
              ! 👋🏻
            </h1>
          </div>
        )}
        <div className="max-w-7xl mx-auto pt-2 px-2 sm:px-6 lg:px-8">
          {!isCheckingProfile && !showProfileWelcome && (
            <DashboardAnalytics
              applicationStats={applicationStats}
              applicationStatsLoading={applicationsLoading}
              profileViewsCount={profileViewsCount}
              profileViewsLoading={cvViewsLoading && applicationsLoading}
              dailyPick={dailyPickJob}
              dailyPickLoading={georgianJobsLoading && worldwideJobsLoading}
              userRole={userFinalRole || undefined}
            />
          )}
        </div>

        {/* Mobile scroll-down indicator */}
        <div className="mt-auto flex justify-center pb-7 pt-1 md:hidden">
          <motion.button
            type="button"
            onClick={() =>
              jobsSectionRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              })
            }
            aria-label={language === "ka" ? "ჩამოსქროლე" : "Scroll down"}
            animate={{ y: [0, 5, 0] }}
            transition={{
              duration: 1.6,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <span>{language === "ka" ? "ჩამოსქროლე" : "Scroll down"}</span>
            <ChevronDown className="h-4 w-4" />
          </motion.button>
        </div>
      </div>

      <div
        ref={jobsSectionRef}
        className="max-w-7xl mx-auto snap-start snap-always scroll-mt-[68px] pb-20 md:pb-6 px-2 sm:px-6 lg:px-8"
      >
        <div className="space-y-6">
          {/* Main Content - Top Jobs and Courses */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.06 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="space-y-6 pt-6 md:pt-8"
          >
            {isCheckingProfile ? (
              <div className="space-y-4">
                <Skeleton className="h-7 w-56" />
                <Skeleton className="h-72 w-full rounded-3xl" />
              </div>
            ) : (
              <>
                {renderJobsCarouselSection({
                  title: "Georgian jobs for you",
                  jobs: transformedGeorgianJobs,
                  isLoading: georgianJobsLoading,
                  error: georgianJobsError,
                  emptyMessage: "No Georgian jobs available right now.",
                  scrollRef: georgiaJobsScrollRef,
                  onScroll: scrollGeorgiaJobs,
                  scrollLabel: "Georgian jobs",
                })}

                {renderJobsCarouselSection({
                  title: "Worldwide jobs for you",
                  jobs: transformedWorldwideJobs,
                  isLoading: worldwideJobsLoading,
                  error: worldwideJobsError,
                  emptyMessage:
                    "No jobs found. Try adjusting your search criteria.",
                  scrollRef: jobsScrollRef,
                  onScroll: scrollJobs,
                  scrollLabel: "worldwide jobs",
                })}
              </>
            )}

            {!isCheckingProfile && !showProfileWelcome ? (
              <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  {/* <GraduationCap className="h-6 w-6 text-breneo-blue" /> */}
                  <h2 className="text-lg font-bold text-gray-900">
                    Top courses picked for you
                  </h2>
                </div>
                {!coursesLoading && filteredCourses.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="icon"
                      className={dashboardCarouselNavButtonClass}
                      onClick={() => scrollCourses("left")}
                      aria-label="Scroll courses left"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      className={dashboardCarouselNavButtonClass}
                      onClick={() => scrollCourses("right")}
                      aria-label="Scroll courses right"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>

              {coursesLoading ? (
                <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory -mx-2 px-2">
                  {[...Array(3)].map((_, i) => (
                    <Card
                      key={i}
                      className="relative flex-shrink-0 snap-start w-[calc((100%-2rem)/3)] min-w-[280px]"
                    >
                      <CardContent className="p-0">
                        <Skeleton className="aspect-[2.58/1] w-full rounded-t-3xl" />
                        <div className="p-4">
                          <Skeleton className="h-5 w-3/4 mb-2" />
                          <Skeleton className="h-4 w-1/2 mb-3" />
                          <Skeleton className="h-3 w-full" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : filteredCourses.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <GraduationCap className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-500">
                      No courses available at the moment.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div
                  ref={coursesScrollRef}
                  className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory -mx-2 px-2"
                >
                  {filteredCourses.map((course) => {
                    const isCourseSaved = savedCourseIds.includes(
                      String(course.id),
                    );
                    return (
                      <Link
                        key={course.id}
                        to={`/course/${course.id}`}
                        className="flex-shrink-0 snap-start w-[calc((100%-2rem)/3)] min-w-[280px] block"
                      >
                        <Card className="relative transition-all duration-200 cursor-pointer group rounded-3xl w-full flex flex-col hover:shadow-soft">
                          <CardContent className="p-0 overflow-hidden rounded-3xl flex flex-col flex-grow relative">
                            <div className="relative aspect-[2.58/1] w-full overflow-hidden rounded-t-3xl isolate">
                              <img
                                src={course.image}
                                alt={course.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200 origin-center"
                                style={{ transformOrigin: "center center" }}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src =
                                    "/lovable-uploads/no_photo.png";
                                }}
                              />
                            </div>
                            <div className="p-3 flex flex-col flex-grow min-h-[112px]">
                              <h3 className="font-semibold text-base mb-2 line-clamp-2 group-hover:text-breneo-blue transition-colors">
                                {course.title}
                              </h3>

                              <div className="flex items-center justify-between gap-3 mt-auto flex-wrap">
                                <div className="flex min-w-0 items-center gap-2">
                                  <div
                                    role="link"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      navigate(course.academyId
                                        ? `/academy/${course.academyId}`
                                        : `/academy/${createAcademySlug(course.provider)}`);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        navigate(course.academyId
                                          ? `/academy/${course.academyId}`
                                          : `/academy/${createAcademySlug(course.provider)}`);
                                      }
                                    }}
                                    className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-1 text-left transition-colors hover:opacity-75"
                                    aria-label={`View ${homeAcademyProfiles[course.academyId || ""]?.name || course.provider || "Academy"}`}
                                  >
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white text-xs font-semibold text-muted-foreground">
                                    {homeAcademyProfiles[course.academyId || ""]?.logo || course.academyLogo ? (
                                      <img
                                        src={homeAcademyProfiles[course.academyId || ""]?.logo || course.academyLogo}
                                        alt=""
                                        className="h-full w-full object-cover"
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display = "none";
                                        }}
                                      />
                                    ) : (
                                      (course.provider.trim().charAt(0).toUpperCase() || "A")
                                    )}
                                  </div>
                                  <span className="truncate text-sm font-medium text-foreground">
                                    {homeAcademyProfiles[course.academyId || ""]?.name || course.provider || "Academy"}
                                  </span>
                                  </div>
                                </div>
                                <Button
                                  variant="secondary"
                                  size="icon"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    saveCourseMutation.mutate(
                                      String(course.id),
                                    );
                                  }}
                                  aria-label={
                                    isCourseSaved
                                      ? "Unsave course"
                                      : "Save course"
                                  }
                                  className={cn(
                                    "bg-[#E6E7EB] hover:bg-[#E6E7EB]/90 dark:bg-[#3A3A3A] dark:hover:bg-[#4A4A4A] h-10 w-10 flex-shrink-0",
                                    isCourseSaved
                                      ? "text-breneo-blue bg-breneo-blue/10 hover:bg-breneo-blue/15 dark:bg-breneo-blue/20 dark:hover:bg-breneo-blue/30"
                                      : "text-black dark:text-white",
                                  )}
                                >
                                  <Bookmark
                                    className={cn(
                                      "h-4 w-4 transition-colors",
                                      isCourseSaved
                                        ? "text-breneo-blue fill-breneo-blue animate-heart-pop"
                                        : "text-black dark:text-white",
                                    )}
                                  />
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    );
                  })}
                </div>
              )}
              </div>
            ) : null}
          </motion.div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default UserHome;
