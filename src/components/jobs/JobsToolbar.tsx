import { JobsViewSwitcher } from "@/components/jobs/JobsViewSwitcher";
import type { JobsView } from "./jobsView";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, SlidersHorizontal } from "@/components/icons";
import { useTranslation } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

type JobsToolbarProps = {
  activeView: JobsView;
  search: string;
  onSearchChange: (value: string) => void;
  onSearch: () => void;
  onOpenFilters: () => void;
  hasActiveFilters?: boolean;
};

/** Keep the existing mobile dock, with a compact inline toolbar on desktop. */
export function JobsToolbar({
  activeView,
  search,
  onSearchChange,
  onSearch,
  onOpenFilters,
  hasActiveFilters = false,
}: JobsToolbarProps) {
  const t = useTranslation();
  return (
    <div className="contents md:mb-6 md:flex md:items-center md:gap-3">
      <JobsViewSwitcher activeView={activeView} className="md:mb-0 md:p-0 md:shrink-0 md:[container-type:normal]" />

      <form
        role="search"
        aria-label={t.jobs.search}
        onSubmit={(event) => {
          event.preventDefault();
          onSearch();
        }}
        className="hidden min-w-0 flex-1 items-center gap-2 md:ml-auto md:flex md:max-w-[460px]"
      >
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 pl-4 focus-within:ring-2 focus-within:ring-breneo-blue/30 dark:border-gray-800 dark:bg-[#242424]">
          <Input
            type="search"
            aria-label={t.jobs.searchPlaceholder}
            placeholder={t.jobs.searchPlaceholder}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            className="h-auto min-w-0 flex-1 border-0 bg-transparent px-0 py-0 text-sm text-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <Button
            type="submit"
            size="icon"
            aria-label={t.jobs.search}
            className="h-10 w-10 shrink-0 rounded-full bg-breneo-blue text-white hover:bg-breneo-blue/90"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          aria-haspopup="dialog"
          aria-label={t.jobs.filters}
          onClick={onOpenFilters}
          className={cn(
            "rounded-full border-gray-200 bg-white hover:bg-gray-50 dark:border-gray-800 dark:bg-[#242424] dark:hover:bg-[#343434]",
            hasActiveFilters && "border-breneo-blue/30 bg-breneo-blue/10 text-breneo-blue dark:bg-breneo-blue/20",
          )}
        >
          <SlidersHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
