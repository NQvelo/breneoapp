import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { JobsToolbar } from "./JobsToolbar";

vi.mock("@/contexts/LanguageContext", () => ({
  useTranslation: () => ({
    jobs: { search: "Search", searchPlaceholder: "Search jobs", filters: "Filters" },
  }),
}));
vi.mock("./JobsViewSwitcher", () => ({
  JobsViewSwitcher: ({ activeView }: { activeView: string }) => (
    <div data-view={activeView}>Job views</div>
  ),
}));

const makeProps = () => ({
  activeView: "all" as const,
  search: "Designer",
  onSearchChange: vi.fn(),
  onSearch: vi.fn(),
  onOpenFilters: vi.fn(),
});

describe("JobsToolbar", () => {
  it("keeps the same control layout and search draft on both tabs", () => {
    const props = makeProps();
    const recommended = renderToStaticMarkup(
      <JobsToolbar {...props} activeView="recommended" />,
    );
    const all = renderToStaticMarkup(<JobsToolbar {...props} activeView="all" />);
    expect(recommended.replace('data-view="recommended"', 'data-view="all"')).toBe(all);
  });

  it("renders the switchbar, pill-shaped desktop search and dialog trigger in one row", () => {
    const markup = renderToStaticMarkup(<JobsToolbar {...makeProps()} />);
    expect(markup).toContain("md:flex md:items-center md:gap-3");
    expect(markup).toContain('data-view="all"');
    expect(markup).toContain('role="search"');
    expect(markup).toContain('value="Designer"');
    expect(markup).toContain("rounded-full");
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain('aria-label="Filters"');
    expect(markup).not.toContain(">Filters<");
    expect(markup).not.toContain("shadow-sm");
  });

  it("keeps search submission and filter opening independent", () => {
    const props = makeProps();
    const toolbar = JobsToolbar(props);
    const form = toolbar.props.children[1];
    const filterButton = form.props.children[1];
    const preventDefault = vi.fn();
    form.props.onSubmit({ preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(props.onSearch).toHaveBeenCalledOnce();
    expect(props.onOpenFilters).not.toHaveBeenCalled();
    expect(filterButton.props.type).toBe("button");
    filterButton.props.onClick();
    expect(props.onOpenFilters).toHaveBeenCalledOnce();
    expect(props.onSearch).toHaveBeenCalledOnce();
  });

  it("highlights active filters", () => {
    const markup = renderToStaticMarkup(
      <JobsToolbar {...makeProps()} hasActiveFilters />,
    );
    expect(markup).toContain("border-breneo-blue/30");
  });
});
