import { Switchbar } from "@/components/ui/switchbar";
import { useTranslation } from "@/contexts/LanguageContext";
import { useLocation, useNavigate } from "react-router-dom";
import type { JobsView } from "./jobsView";

export function JobsViewSwitcher({ activeView, className }: { activeView: JobsView; className?: string }) {
  const t = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();

  return (
    <Switchbar
      options={[
        { value: "recommended", label: t.jobs.recommendedTab },
        { value: "all", label: t.jobs.allJobsTab },
      ]}
      value={activeView}
      onValueChange={(view: JobsView) => {
        // Keep filters and scroll state when the current view is selected again.
        if (view !== activeView) {
          navigate({ search, hash: `#${view}` });
        }
      }}
      label={t.jobs.title}
      className={className}
    />
  );
}
