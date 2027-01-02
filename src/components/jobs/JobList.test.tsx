import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { useMobile } from "@/hooks/use-mobile";
import { JobList, JobListHeading, JobListSkeleton } from "./JobList";
import { matchToJobListItem } from "./jobListItem";

vi.mock("@/hooks/use-mobile", () => ({ useMobile: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock("@/hooks/useMyApplications", () => ({ MY_APPLICATIONS_QUERY_KEY: ["applications"] }));
vi.mock("@/api/jobs/jobApplicationsApi", () => ({ toggleSavedJob: vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));

describe("shared jobs list", () => {
  it.each([
    ["Recommended Jobs", 3, "Recommended Jobs (3)"],
    ["All Jobs", 0, "All Jobs (0)"],
    ["All Jobs", undefined, "All Jobs"],
  ] as const)("shows the %s heading with count %s", (title, count, expected) => {
    const markup = renderToStaticMarkup(<JobListHeading title={title} count={count} />);
    expect(markup).toContain(`>${expected}</h2>`);
  });

  it.each([true, false])("keeps match order, metadata and bookmarks (mobile: %s)", (mobile) => {
    vi.mocked(useMobile).mockReturnValue(mobile);
    const match = {
      id: 42, title: "Product Designer", company: "Example Studio", location: "Tbilisi",
      employment_type: "FULLTIME", work_mode: "unknown", workplace_type: "remote",
      match_percent: 92, posted_at: null, skills_percent: null,
      experience_percent: null, industry_percent: null,
    };
    const jobs = [
      matchToJobListItem(match, ["42"]),
      matchToJobListItem({ ...match, id: 67, title: "Illustrator", match_percent: 78 }, ["42"]),
    ];
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <JobList jobs={jobs} />
      </QueryClientProvider>,
    );

    expect(markup).toContain("divide-y");
    expect(markup).toContain("Product Designer");
    expect(markup).toContain("Illustrator");
    expect(markup.indexOf("Product Designer")).toBeLessThan(markup.indexOf("Illustrator"));
    expect(markup).toContain("Tbilisi");
    expect(markup).toContain("Remote");
    expect(markup).toContain("92%");
    expect(markup).toContain("78%");
    expect(markup).toContain('aria-label="View Example Studio"');
    expect(markup).toContain('aria-label="Unsave job"');
    expect(markup).toContain('aria-label="Save job"');
    expect(markup.includes("group-hover:opacity-100")).toBe(!mobile);
  });

  it("uses the same loading layout for three recommendations and six search rows", () => {
    expect(renderToStaticMarkup(<JobListSkeleton count={3} />).match(/animate-pulse/g)).toHaveLength(3);
    expect(renderToStaticMarkup(<JobListSkeleton />).match(/animate-pulse/g)).toHaveLength(6);
  });
});
