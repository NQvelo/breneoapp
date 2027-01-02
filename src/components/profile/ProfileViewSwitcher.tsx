import { Switchbar } from "@/components/ui/switchbar";

export type ProfileToolbarView = "profile" | "jobs" | "courses";

const profileOptions = [
  { value: "profile", label: "Profile" },
  { value: "jobs", label: "Management" },
] as const;

const managementOptions = [
  { value: "profile", label: "Profile" },
  { value: "jobs", label: "Jobs" },
  { value: "courses", label: "Courses" },
] as const;

interface ProfileViewSwitcherProps {
  activeView: ProfileToolbarView;
  onProfile: () => void;
  onJobs: () => void;
  onCourses: () => void;
}

export function ProfileViewSwitcher({
  activeView,
  onProfile,
  onJobs,
  onCourses,
}: ProfileViewSwitcherProps) {
  const handlers = { profile: onProfile, jobs: onJobs, courses: onCourses };
  return (
    <Switchbar
      animateOptions
      label="Profile views"
      className="md:justify-center md:mb-2 md:pb-2"
      value={activeView}
      onValueChange={(view: ProfileToolbarView) => handlers[view]()}
      options={activeView === "profile" ? profileOptions : managementOptions}
    />
  );
}
