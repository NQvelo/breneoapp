import { useEffect, useState } from "react";
import { useEnrolledCourses } from "@/hooks/useEnrolledCourses";
import { useCompletedAtoms } from "@/hooks/useCompletedAtoms";
import {
  ATOM_QUIZ_XP_UPDATED_EVENT,
  getAtomQuizXpTotal,
} from "@/lib/atomQuizXp";

export const XP_PER_COURSE_ENROLLMENT = 10;
export const XP_PER_ATOM_COMPLETION = 0;

export interface UserXp {
  xp: number;
  courseEnrollmentsCount: number;
  atomCompletionsCount: number;
  atomQuizXp: number;
  isLoading: boolean;
  /** All sources have loaded, so the counts are real rather than fallback zeros. */
  isReady: boolean;
}

/**
 * XP derived from course enrollments (10 XP each) and actual atom quiz scores
 * (1 XP per correct answer shown in QuizResultModal).
 */
export function useUserXp(
  enabled: boolean,
  userId?: string | number,
): UserXp {
  const { data: enrolledCourses, isLoading: loadingCourses } =
    useEnrolledCourses(enabled, userId);
  const { data: atomCompletionsCount, isLoading: loadingAtoms } =
    useCompletedAtoms(enabled);

  const [atomQuizXp, setAtomQuizXp] = useState<number>(() =>
    enabled ? getAtomQuizXpTotal(userId) : 0,
  );

  useEffect(() => {
    if (!enabled) {
      setAtomQuizXp(0);
      return;
    }

    const sync = () => setAtomQuizXp(getAtomQuizXpTotal(userId));
    sync();

    window.addEventListener(ATOM_QUIZ_XP_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ATOM_QUIZ_XP_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [enabled, userId]);

  const courseEnrollmentsCount = enrolledCourses?.length ?? 0;

  return {
    xp: courseEnrollmentsCount * XP_PER_COURSE_ENROLLMENT + atomQuizXp,
    courseEnrollmentsCount,
    atomCompletionsCount,
    atomQuizXp,
    isLoading: enabled && (loadingCourses || loadingAtoms),
    isReady: enabled && enrolledCourses !== undefined && !loadingAtoms,
  };
}
