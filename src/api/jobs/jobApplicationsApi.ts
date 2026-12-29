import { invalidateJobMatches } from "@/queryClient";
import { TokenManager } from "@/api/auth/tokenManager";
import { getJobApplicationsApiBaseUrl } from "@/api/employer/employerJobsApiBase";
import type { JobApplicationUserFields } from "@/api/jobs/applicationUserFields";

export type { JobApplicationUserFields } from "@/api/jobs/applicationUserFields";
export {
  applicationUserDisplayName,
  applicationUserEmail,
} from "@/api/jobs/applicationUserFields";

export interface AppBffEnvelope<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

export interface ApplicationJobSummary {
  title?: string;
  company_name?: string;
  logo?: string;
  logo_upload?: string;
  company_logo?: string;
  location?: string;
  [key: string]: unknown;
}

export interface JobApplicationItem extends JobApplicationUserFields {
  job_id?: string | number;
  jobId?: string | number;
  status?: "saved" | "applied" | "in_review" | "interview" | "done" | string;
  applied_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  employer_viewed_cv?: boolean;
  employer_first_viewed_at?: string;
  employer_cv_view_count?: number;
  job?: ApplicationJobSummary;
  [key: string]: unknown;
}

export interface MyApplicationsPage {
  items: JobApplicationItem[];
  pagination?: {
    page?: number;
    limit?: number;
    total?: number;
    [key: string]: unknown;
  };
}

export type JobApplicationStatus =
  | "saved"
  | "applied"
  | "in_review"
  | "interview"
  | "done";

export function applicationStatusLabel(
  status: string | undefined,
): string {
  switch (status) {
    case "saved":
      return "Saved";
    case "applied":
      return "Applied";
    case "in_review":
      return "In review";
    case "interview":
      return "Interview";
    case "done":
      return "Done";
    default:
      return status || "Unknown";
  }
}

export function isJobApplicationStatus(
  status: string,
): status is JobApplicationStatus {
  return ["saved", "applied", "in_review", "interview", "done"].includes(
    status,
  );
}

export class AppBffAuthError extends Error {
  constructor(message = "Sign in to manage job applications.") {
    super(message);
    this.name = "AppBffAuthError";
  }
}

export class AlreadyAppliedError extends Error {
  constructor(message = "Already applied") {
    super(message);
    this.name = "AlreadyAppliedError";
  }
}

function authHeaders(): HeadersInit {
  const token = TokenManager.getAccessToken();
  if (!token) {
    throw new AppBffAuthError();
  }
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

function applicationsUrl(path: string, query?: Record<string, string>): string {
  const base = getJobApplicationsApiBaseUrl().replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(p, `${base}/`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value) url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

async function parseJson(res: Response): Promise<AppBffEnvelope> {
  const text = await res.text();
  if (!text) return { success: res.ok };
  try {
    return JSON.parse(text) as AppBffEnvelope;
  } catch {
    return { success: false, message: text };
  }
}

async function requestApplicationsApi<T>(
  path: string,
  init: RequestInit,
  query?: Record<string, string>,
): Promise<T> {
  const res = await fetch(applicationsUrl(path, query), {
    ...init,
    headers: {
      ...authHeaders(),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const body = await parseJson(res);

  if (res.status === 401) {
    throw new AppBffAuthError(
      typeof body.message === "string" ? body.message : undefined,
    );
  }

  if (!res.ok || !body.success) {
    if (body.error === "already_applied") {
      throw new AlreadyAppliedError(
        typeof body.message === "string" ? body.message : undefined,
      );
    }
    throw new Error(
      typeof body.message === "string" && body.message
        ? body.message
        : `Request failed (${res.status})`,
    );
  }

  if (init.method && init.method !== "GET") invalidateJobMatches();
  return body.data as T;
}

export function jobIdFromApplication(item: JobApplicationItem): string {
  const id = item.job_id ?? item.jobId;
  return id != null ? String(id) : "";
}

function extractApplicationsPage(data: unknown): MyApplicationsPage {
  if (!data || typeof data !== "object") {
    return { items: [] };
  }
  const d = data as Record<string, unknown>;
  const items = d.items ?? d.applications ?? d.results;
  if (Array.isArray(items)) {
    return {
      items: items as JobApplicationItem[],
      pagination:
        d.pagination && typeof d.pagination === "object"
          ? (d.pagination as MyApplicationsPage["pagination"])
          : undefined,
    };
  }
  if (Array.isArray(data)) {
    return { items: data as JobApplicationItem[] };
  }
  return { items: [] };
}

/** POST apply through the authenticated server-side BFF. */
export async function applyToJob(jobId: string): Promise<unknown> {
  const id = encodeURIComponent(String(jobId).trim());
  return requestApplicationsApi(`/api/app/jobs/${id}/apply`, {
    method: "POST",
  });
}

/** POST save through the authenticated server-side BFF. */
export async function saveJob(jobId: string): Promise<JobApplicationItem> {
  const id = encodeURIComponent(String(jobId).trim());
  return requestApplicationsApi<JobApplicationItem>(
    `/api/app/jobs/${id}/save`,
    { method: "POST" },
  );
}

/** DELETE save through the authenticated server-side BFF. */
export async function unsaveJob(jobId: string): Promise<unknown> {
  const id = encodeURIComponent(String(jobId).trim());
  return requestApplicationsApi(`/api/app/jobs/${id}/save`, {
    method: "DELETE",
  });
}

export function toggleSavedJob(
  jobId: string,
  currentlySaved: boolean,
): Promise<unknown> {
  return currentlySaved ? unsaveJob(jobId) : saveJob(jobId);
}

/** PATCH tracking status through the authenticated server-side BFF. */
export async function updateApplicationStatus(
  jobId: string,
  status: JobApplicationStatus,
): Promise<JobApplicationItem> {
  const id = encodeURIComponent(String(jobId).trim());
  const updated = await requestApplicationsApi<JobApplicationItem>(
    `/api/app/jobs/${id}/application/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
  );
  if (!updated || !isJobApplicationStatus(String(updated.status ?? ""))) {
    throw new Error("The API returned an invalid application status.");
  }
  return updated;
}

/** GET my applications through the authenticated server-side BFF. */
export async function fetchMyApplications(
  page = 1,
  status?: JobApplicationStatus,
): Promise<MyApplicationsPage> {
  const query = {
    page: String(page),
    ...(status ? { status } : {}),
  };
  const data = await requestApplicationsApi<unknown>(
    "/api/app/users/me/applications",
    { method: "GET" },
    query,
  );
  return extractApplicationsPage(data);
}

const MAX_APPLICATION_PAGES = 50;

/** Walks every page of {@link fetchMyApplications} using `pagination.total`. */
export async function fetchAllMyApplications(
  status?: JobApplicationStatus,
): Promise<MyApplicationsPage> {
  const first = await fetchMyApplications(1, status);
  const items = [...first.items];
  const total = first.pagination?.total;

  if (typeof total === "number") {
    for (
      let page = 2;
      items.length < total && page <= MAX_APPLICATION_PAGES;
      page++
    ) {
      const next = await fetchMyApplications(page, status);
      if (next.items.length === 0) break;
      items.push(...next.items);
    }
  }

  return { items, pagination: first.pagination };
}

/** DELETE withdraw through the authenticated server-side BFF. */
export async function withdrawJobApplication(jobId: string): Promise<unknown> {
  const id = encodeURIComponent(String(jobId).trim());
  return requestApplicationsApi(`/api/app/jobs/${id}/application`, {
    method: "DELETE",
  });
}

/** POST explicit confirmation after the user submits an external application. */
export async function confirmExternalApplication(
  jobId: string,
): Promise<JobApplicationItem> {
  const id = encodeURIComponent(String(jobId).trim());
  return requestApplicationsApi<JobApplicationItem>(
    `/api/app/jobs/${id}/application/confirm-external`,
    { method: "POST" },
  );
}

/** @deprecated Use `JobApplicationItem` */
export type JobApplicationRecord = JobApplicationItem;
