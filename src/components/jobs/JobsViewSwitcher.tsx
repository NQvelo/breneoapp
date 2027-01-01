import { Switchbar } from "@/components/ui/switchbar";
import { useTranslation } from "@/contexts/LanguageContext";
import { useLocalizedNavigate } from "@/hooks/useLocalizedNavigate";

export type JobsView = "recommended" | "all";

export function JobsViewSwitcher({ activeView }: { activeView: JobsView }) {
  const t = useTranslation();
  const navigate = useLocalizedNavigate();

  return (
    <Switchbar<JobsView>
      options={[
        { value: "recommended", label: t.jobs.recommendedTab },
        { value: "all", label: t.jobs.allJobsTab },
      ]}
      value={activeView}
      onValueChange={(view) => {
        // Keep filters and scroll state when the current view is selected again.
        if (view !== activeView) {
          navigate(view === "all" ? "/jobs/search" : "/jobs");
        }
      }}
      layoutId="jobs-view-switchbar-pill"
      label={t.jobs.title}
    />
  );
}
