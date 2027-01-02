import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { jobsViewFromLocation } from "./jobsView";
import { JobsViewSwitcher } from "./JobsViewSwitcher";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock("@/contexts/LanguageContext", () => ({
  useTranslation: () => ({
    jobs: {
      title: "Jobs",
      recommendedTab: "Recommended",
      allJobsTab: "All Jobs",
    },
  }),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/ka/jobs", search: "?search=engineer&page=2" }),
}));

vi.mock("@/components/layout/mobileBottomDock", () => ({
  MobileBottomDockExtension: ({ children }: { children: ReactNode }) =>
    children,
}));

describe("JobsViewSwitcher", () => {
  beforeEach(() => navigate.mockClear());

  it("shows the two views and highlights Recommended on the Jobs page", () => {
    const markup = renderToStaticMarkup(
      <JobsViewSwitcher activeView="recommended" />,
    );
    expect(markup).toContain("Recommended");
    expect(markup).toContain('data-glass=""');
    expect(markup.match(/class="glass-surface__lens"/g)).toHaveLength(1);
    expect(markup).toContain('role="group"');
    expect(markup).toContain("All Jobs");
    const buttons = markup.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('aria-pressed="true"');
    expect(buttons[0]).toContain("Recommended");
    expect(buttons[1]).toContain('aria-pressed="false"');
    expect(buttons[1]).toContain("All Jobs");
  });

  it("highlights All Jobs in the All Jobs section", () => {
    const markup = renderToStaticMarkup(<JobsViewSwitcher activeView="all" />);
    const buttons = markup.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('aria-pressed="false"');
    expect(buttons[1]).toContain('aria-pressed="true"');
    expect(buttons[1]).toContain("All Jobs");
  });

  it("keeps the localized path and search through tab changes, Back and Forward", async () => {
    const { createMemoryRouter } =
      await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
    const pathname = "/ka/jobs";
    const search = "?search=engineer&page=2";
    const router = createMemoryRouter([{ path: pathname }], {
      initialEntries: [pathname + search + "#recommended"],
    });
    const expectView = (view: "recommended" | "all") => {
      expect(router.state.location).toMatchObject({ pathname, search, hash: `#${view}` });
      expect(jobsViewFromLocation(router.state.location)).toBe(view);
    };

    try {
      for (const view of ["all", "recommended"] as const) {
        const activeView = jobsViewFromLocation(router.state.location);
        JobsViewSwitcher({ activeView }).props.onValueChange(view);
        await router.navigate(navigate.mock.lastCall![0]);
        expectView(view);
      }
      await router.navigate(-1);
      expectView("all");
      await router.navigate(1);
      expectView("recommended");
    } finally {
      router.dispose();
    }
  });

  it("does not reset filters or navigation on reselecting the active view", () => {
    JobsViewSwitcher({ activeView: "all" }).props.onValueChange("all");
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("jobsViewFromLocation", () => {
  it.each([
    ["", "", "recommended"],
    ["", "?utm_source=email", "recommended"],
    ["#all", "", "all"],
    ["", "?search=engineer", "all"],
    ["", "?skills=React&page=2", "all"],
    ["#recommended", "?skills=React&page=2", "recommended"],
    ["#all", "?skills=React&page=2", "all"],
  ])("selects the section for /jobs%s with query %s", (hash, search, view) => {
    expect(jobsViewFromLocation({ hash, search })).toBe(view);
  });
});
