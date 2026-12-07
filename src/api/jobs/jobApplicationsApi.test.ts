import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/auth/tokenManager", () => ({
  TokenManager: { getAccessToken: () => "test-token" },
}));

vi.mock("@/api/employer/employerJobsApiBase", () => ({
  getJobApplicationsApiBaseUrl: () => "https://bff.example",
}));

import { updateApplicationStatus } from "@/api/jobs/jobApplicationsApi";

describe("updateApplicationStatus", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("PATCHes the authenticated BFF and returns the API application", async () => {
    const application = {
      job_id: "job/123",
      status: "interview",
      updated_at: "2025-02-01T10:00:00Z",
    };
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ success: true, message: "Updated", data: application }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      updateApplicationStatus("job/123", "interview"),
    ).resolves.toEqual(application);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://bff.example/api/app/jobs/job%2F123/application/status",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
        body: JSON.stringify({ status: "interview" }),
      }),
    );
  });

  it("rejects a successful envelope with an invalid returned status", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { job_id: "job-1", status: "unknown" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      updateApplicationStatus("job-1", "applied"),
    ).rejects.toThrow("The API returned an invalid application status.");
  });

  it("rejects a failed HTTP response even if its envelope says success", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { job_id: "job-1", status: "interview" },
        }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      updateApplicationStatus("job-1", "interview"),
    ).rejects.toThrow("Request failed (500)");
  });
});
