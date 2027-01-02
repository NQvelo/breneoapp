import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { toggleSavedJob } from "@/api/jobs/jobApplicationsApi";
import { Bookmark, Briefcase, Clock, MapPin } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RadialProgress } from "@/components/ui/radial-progress";
import { useAuth } from "@/contexts/AuthContext";
import { useMobile } from "@/hooks/use-mobile";
import { MY_APPLICATIONS_QUERY_KEY } from "@/hooks/useMyApplications";
import { cn } from "@/lib/utils";
import { getMatchQualityLabel } from "@/utils/jobMatchUtils";
import { CompanyLogo } from "./CompanyLogo";
import { CompanyNameLink } from "./CompanyNameLink";
import { JobListingMetaBadges } from "./JobListingMetaBadges";
import type { JobListItem } from "./jobListItem";

export function JobListHeading({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="text-lg font-bold">
      {title}{count !== undefined && ` (${count})`}
    </h2>
  );
}

export function JobListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {[...Array(count)].map((_, i) => (
        <Card key={i}>
          <CardContent className="p-4">
            <div className="animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/4 mb-2"></div>
              <div className="h-6 bg-gray-200 rounded w-1/2 mb-4"></div>
              <div className="h-4 bg-gray-200 rounded w-full"></div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function SaveButton({ job, onSave, className }: {
  job: JobListItem;
  onSave: (job: JobListItem) => void;
  className?: string;
}) {
  return (
    <Button
      variant="secondary"
      size="icon"
      onClick={(e) => {
        e.stopPropagation();
        onSave(job);
      }}
      aria-label={job.is_saved ? "Unsave job" : "Save job"}
      className={cn(
        "shrink-0 bg-[#E6E7EB] hover:bg-[#E6E7EB]/90 dark:bg-[#3A3A3A] dark:hover:bg-[#4A4A4A] h-10 w-10",
        className,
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
  );
}

export function JobList({ jobs }: { jobs: readonly JobListItem[] }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isMobile = useMobile();
  const saveJobMutation = useMutation({
    mutationFn: async (job: JobListItem) => {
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

  return (
    <div className="rounded-3xl bg-white dark:bg-[#242424] overflow-hidden divide-y divide-gray-200 dark:divide-gray-700">
      {jobs.map((job) => (
        <div
          key={job.id}
          className="group cursor-pointer transition-colors hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
          onClick={() => {
            if (job.id?.trim()) navigate(`/jobs/${encodeURIComponent(job.id)}`);
          }}
        >
          <div
            className={
              isMobile ? "px-5 pt-5 pb-4 flex flex-col flex-grow" : "p-0"
            }
          >
            {isMobile ? (
              <>
                <div className="flex items-start gap-3 mb-3">
                  <CompanyLogo
                    src={job.company_logo}
                    companyName={job.company_name || job.company}
                    className="h-10 w-10 rounded-full"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm min-w-0">
                      <CompanyNameLink
                        name={job.company_name || job.company}
                        className="font-semibold text-sm"
                      />
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-500 truncate">
                      {job.location}
                    </p>
                  </div>
                </div>

                <h4 className="font-bold text-base mb-2 line-clamp-2 leading-6">
                  {job.title}
                </h4>

                <JobListingMetaBadges
                  className="mt-1"
                  employmentType={job.employment_type}
                  workArrangement={job.work_arrangement}
                  salary={job.salary}
                />

                <div className="mt-5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <RadialProgress
                      value={job.matchPercentage ?? 0}
                      size={40}
                      strokeWidth={4}
                      showLabel={false}
                      percentageTextSize="sm"
                      className="text-breneo-blue flex-shrink-0"
                    />
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-100 whitespace-nowrap">
                      {getMatchQualityLabel(job.matchPercentage)}
                    </span>
                  </div>
                  <SaveButton job={job} onSave={saveJobMutation.mutate} />
                </div>
              </>
            ) : (
              <div className="flex gap-4">
                {/* Left Section - Job Details (desktop) */}
                <div className="flex-1 p-4 min-w-0">
                  <div className="flex items-start gap-4">
                    <CompanyLogo
                      src={job.company_logo}
                      companyName={job.company_name || job.company}
                      className="h-12 w-12"
                    />

                    {/* Job Info */}
                    <div className="flex-1 min-w-0">
                      <div className="mb-1 md:mb-2">
                        <h3 className="font-normal text-sm text-gray-600 mb-1 min-w-0">
                          <CompanyNameLink
                            name={job.company_name || job.company}
                            className="font-normal text-sm text-gray-600"
                          />
                        </h3>
                        <h4 className="font-bold text-base md:text-lg mb-1 md:mb-2 line-clamp-2 md:line-clamp-3">
                          {job.title}
                        </h4>
                      </div>

                      {/* Desktop: All details in one row */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-4 w-4" />
                            <span>{job.location}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-4 w-4" />
                            <span>{job.employment_type}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Briefcase className="h-4 w-4" />
                            <span>{job.work_arrangement}</span>
                          </div>
                          {job.salary ? (
                            <div className="flex items-center gap-1.5">
                              <span>{job.salary}</span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: default = match bar + text (stacked); hover = save button top right */}
                <div className="flex-shrink-0 py-4 pl-4 pr-14 relative w-24 min-h-[88px] flex flex-col items-center justify-center">
                  {/* Default: matching bar with text under it, with padding, offset left from right edge */}
                  <div className="flex flex-col items-center gap-2 px-2 transition-opacity duration-200 group-hover:opacity-0 group-hover:pointer-events-none">
                    <RadialProgress
                      value={job.matchPercentage ?? 0}
                      size={48}
                      strokeWidth={4}
                      showLabel={false}
                      percentageTextSize="md"
                      className="flex-shrink-0 text-gray-400 dark:text-gray-500"
                    />
                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200 whitespace-nowrap text-center">
                      {getMatchQualityLabel(job.matchPercentage)}
                    </span>
                  </div>
                  {/* Hover: save button in top right, same as other pages */}
                  <SaveButton
                    job={job}
                    onSave={saveJobMutation.mutate}
                    className="absolute top-4 right-4 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 transition-opacity duration-200 z-10"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
