import { Loader2 } from "@/components/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  applicationStatusLabel,
  isJobApplicationStatus,
} from "@/api/jobs/jobApplicationsApi";
import { useUpdateApplicationStatus } from "@/hooks/useMyApplications";

const APPLICATION_STATUSES = [
  "saved",
  "applied",
  "in_review",
  "interview",
  "done",
] as const;

function formatUpdatedAt(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

export function ApplicationStatusSelect({
  jobId,
  status,
  updatedAt,
}: {
  jobId: string;
  status?: string;
  updatedAt?: string | null;
}) {
  const updateStatus = useUpdateApplicationStatus();
  const validStatus = status && isJobApplicationStatus(status) ? status : "";
  const updatedDate = formatUpdatedAt(updatedAt);

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      onClick={(event) => event.stopPropagation()}
    >
      <Select
        value={validStatus}
        disabled={!jobId || !validStatus || updateStatus.isPending}
        onValueChange={(value) => {
          if (!jobId || !isJobApplicationStatus(value) || value === validStatus) {
            return;
          }
          updateStatus.mutate({ jobId, status: value });
        }}
      >
        <SelectTrigger
          className="h-9 w-[150px] bg-background"
          aria-label="Application status"
          aria-busy={updateStatus.isPending}
        >
          <SelectValue placeholder="Status" />
          {updateStatus.isPending ? (
            <Loader2 className="ml-2 h-4 w-4 shrink-0 animate-spin" />
          ) : null}
        </SelectTrigger>
        <SelectContent>
          {APPLICATION_STATUSES.map((applicationStatus) => (
            <SelectItem key={applicationStatus} value={applicationStatus}>
              {applicationStatusLabel(applicationStatus)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {updatedDate ? (
        <span className="text-xs text-muted-foreground">
          Updated {updatedDate}
        </span>
      ) : null}
    </div>
  );
}
