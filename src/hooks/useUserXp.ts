import { useEnrolledCourses } from "@/hooks/useEnrolledCourses";
import { useCompletedAtoms } from "@/hooks/useCompletedAtoms";

export const XP_PER_COURSE_ENROLLMENT = 10;
export const XP_PER_ATOM_COMPLETION = 5;

export interface UserXp {
  xp: number;
  courseEnrollmentsCount: number;
  atomCompletionsCount: number;
  isLoading: boolean;
  /** All sources have loaded, so the counts are real rather than fallback zeros. */
  isReady: boolean;
}

/** XP derived from the user's course enrollments and atom quiz completions (job seekers only). */
export function useUserXp(
  enabled: boolean,
  userId?: string | number,
): UserXp {
  const { data: enrolledCourses, isLoading: loadingCourses } =
    useEnrolledCourses(enabled, userId);
  const { data: atomCompletionsCount, isLoading: loadingAtoms } =
    useCompletedAtoms(enabled);

  const courseEnrollmentsCount = enrolledCourses?.length ?? 0;

  return {
    xp:
      courseEnrollmentsCount * XP_PER_COURSE_ENROLLMENT +
      atomCompletionsCount * XP_PER_ATOM_COMPLETION,
    courseEnrollmentsCount,
    atomCompletionsCount,
    isLoading: enabled && (loadingCourses || loadingAtoms),
    isReady: enabled && enrolledCourses !== undefined && !loadingAtoms,
  };
}
