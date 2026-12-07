import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TokenManager } from "@/api/auth/tokenManager";
import {
  AppBffAuthError,
  fetchAllMyApplications,
  applicationStatusLabel,
  isJobApplicationStatus,
  jobIdFromApplication,
  updateApplicationStatus,
  type JobApplicationStatus,
  type JobApplicationItem,
  type MyApplicationsPage,
} from "@/api/jobs/jobApplicationsApi";

export const MY_APPLICATIONS_QUERY_KEY = ["myApplications"] as const;
const SUBMITTED_APPLICATION_STATUSES = new Set([
  "applied",
  "in_review",
  "interview",
  "done",
]);

export interface MyApplicationsResult {
  applications: JobApplicationItem[];
  appliedJobIds: Set<string>;
  pagination?: MyApplicationsPage["pagination"];
}

export interface ApplicationCounts {
  /** Every job application the user has sent. */
  applied: number;
  /** Applications whose CV the employer has opened. */
  viewedByEmployer: number;
  /** Applications whose status mentions an interview. */
  interviews: number;
}

export function useUpdateApplicationStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      jobId,
      status,
    }: {
      jobId: string;
      status: JobApplicationStatus;
    }) => updateApplicationStatus(jobId, status),
    onSuccess: (updated, variables) => {
      const updatedApplication = {
        ...updated,
        job_id: updated.job_id ?? updated.jobId ?? variables.jobId,
      };
      const savedQueryKey = [...MY_APPLICATIONS_QUERY_KEY, "saved"];
      queryClient.setQueryData<MyApplicationsResult>(
        MY_APPLICATIONS_QUERY_KEY,
        (previous) => {
          if (!previous) return previous;
          let found = false;
          const applications = previous.applications.map((application) => {
            if (jobIdFromApplication(application) !== variables.jobId) {
              return application;
            }
            found = true;
            return {
              ...application,
              ...updatedApplication,
              job: updatedApplication.job ?? application.job,
            };
          });
          if (!found && updatedApplication.status === "saved") {
            applications.push(updatedApplication);
          }
          const appliedJobIds = new Set(
            applications
              .filter(
                (application) =>
                  application.status &&
                  isJobApplicationStatus(application.status) &&
                  application.status !== "saved",
              )
              .map(jobIdFromApplication)
              .filter(Boolean),
          );
          return { ...previous, applications, appliedJobIds };
        },
      );
      queryClient.setQueryData<JobApplicationItem[]>(
        savedQueryKey,
        (previous) => {
          const applications = previous ?? [];
          const exists = applications.some(
            (application) =>
              jobIdFromApplication(application) === variables.jobId,
          );
          if (updatedApplication.status !== "saved") {
            return applications.filter(
              (application) =>
                jobIdFromApplication(application) !== variables.jobId,
            );
          }
          if (!exists) return [...applications, updatedApplication];
          return applications.map((application) =>
            jobIdFromApplication(application) === variables.jobId
              ? {
                  ...application,
                  ...updatedApplication,
                  job: updatedApplication.job ?? application.job,
                }
              : application,
          );
        },
      );
      void queryClient.invalidateQueries({
        queryKey: MY_APPLICATIONS_QUERY_KEY,
      });
      toast.success(
        `Status updated to ${applicationStatusLabel(updatedApplication.status)}.`,
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not update application status.");
    },
  });
}

function appliedAtMs(item: JobApplicationItem): number {
  const t = new Date(String(item.applied_at ?? item.created_at ?? "")).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Counts across all pages of the user's applications (same data as the Applied Jobs page). */
export function useMyApplicationCounts(enabled: boolean) {
  return useQuery({
    queryKey: [...MY_APPLICATIONS_QUERY_KEY, "all-counts"],
    queryFn: async (): Promise<ApplicationCounts> => {
      const { items } = await fetchAllMyApplications();
      return {
        applied: items.filter((app) => app.status !== "saved").length,
        viewedByEmployer: items.filter(
          (app) => app.employer_viewed_cv === true,
        ).length,
        interviews: items.filter((app) => app.status === "interview").length,
      };
    },
    enabled: enabled && Boolean(TokenManager.getAccessToken()),
    staleTime: 0,
    retry: (failureCount, error) => {
      if (error instanceof AppBffAuthError) return false;
      return failureCount < 1;
    },
  });
}

export function useMyApplications(enabled: boolean) {
  return useQuery({
    queryKey: MY_APPLICATIONS_QUERY_KEY,
    queryFn: async (): Promise<MyApplicationsResult> => {
      const page = await fetchAllMyApplications();
      const applications = [...page.items].sort(
        (a, b) => appliedAtMs(b) - appliedAtMs(a),
      );
      const appliedJobIds = new Set<string>();
      for (const app of applications) {
        const id = jobIdFromApplication(app);
        if (id && app.status && SUBMITTED_APPLICATION_STATUSES.has(app.status)) {
          appliedJobIds.add(id);
        }
      }
      return {
        applications,
        appliedJobIds,
        pagination: page.pagination,
      };
    },
    enabled: enabled && Boolean(TokenManager.getAccessToken()),
    staleTime: 0,
    refetchInterval: 60_000,
    retry: (failureCount, error) => {
      if (error instanceof AppBffAuthError) return false;
      return failureCount < 1;
    },
  });
}

export function useMySavedApplications(enabled: boolean) {
  return useQuery({
    queryKey: [...MY_APPLICATIONS_QUERY_KEY, "saved"],
    queryFn: async () => {
      const { items } = await fetchAllMyApplications("saved");
      return items.filter((item) => item.status === "saved");
    },
    enabled: enabled && Boolean(TokenManager.getAccessToken()),
    staleTime: 0,
    retry: (failureCount, error) => {
      if (error instanceof AppBffAuthError) return false;
      return failureCount < 1;
    },
  });
}
