import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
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

vi.mock("@/hooks/useLocalizedNavigate", () => ({
  useLocalizedNavigate: () => navigate,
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
    expect(markup).toContain("All Jobs");
    const buttons = markup.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('aria-pressed="true"');
    expect(buttons[0]).toContain("Recommended");
    expect(buttons[1]).toContain('aria-pressed="false"');
    expect(buttons[1]).toContain("All Jobs");
  });

  it("highlights All Jobs on the search page", () => {
    const markup = renderToStaticMarkup(<JobsViewSwitcher activeView="all" />);
    const buttons = markup.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('aria-pressed="false"');
    expect(buttons[1]).toContain('aria-pressed="true"');
    expect(buttons[1]).toContain("All Jobs");
  });

  it("switches between the existing recommended and full-search routes", () => {
    JobsViewSwitcher({ activeView: "recommended" }).props.onValueChange("all");
    expect(navigate).toHaveBeenLastCalledWith("/jobs/search");
    JobsViewSwitcher({ activeView: "all" }).props.onValueChange("recommended");
    expect(navigate).toHaveBeenLastCalledWith("/jobs");
  });

  it("does not reset filters or navigation on reselecting the active view", () => {
    JobsViewSwitcher({ activeView: "all" }).props.onValueChange("all");
    expect(navigate).not.toHaveBeenCalled();
  });
});
