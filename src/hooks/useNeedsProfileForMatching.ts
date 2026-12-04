import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { getMyResume, type SavedResumeResponse } from "@/api/ats";
import { profileApi } from "@/api/profile";
import { fetchSkillTestSkillNames } from "@/hooks/useUserSkillsForMatch";

const emptyResume: SavedResumeResponse = {
  resume: null,
  source_filename: "",
  updated_at: null,
};

/** Server check for the welcome gate. Not stored in localStorage or sessionStorage. */
export const PROFILE_GATE_QUERY_KEY = ["profileGate"] as const;

function isMissing(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

const freshServerCheck = {
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: "always" as const,
  refetchOnWindowFocus: "always" as const,
  retry: 1,
};

/**
 * Matching pages show the welcome screen only when the user has no saved CV,
 * education, work experience, or skills from their profile or assessment.
 */
export function hasProfileDataForMatching({
  hasResume,
  hasEducation,
  hasExperience,
  hasSkills,
}: {
  hasResume: boolean;
  hasEducation: boolean;
  hasExperience: boolean;
  hasSkills: boolean;
}): boolean {
  return hasResume || hasEducation || hasExperience || hasSkills;
}

export function useNeedsProfileForMatching(userId: string | number | undefined) {
  const enabled = userId != null && userId !== "";

  const resumeQuery = useQuery({
    queryKey: [...PROFILE_GATE_QUERY_KEY, userId, "resume"],
    queryFn: async () => {
      try {
        return await getMyResume();
      } catch (error) {
        if (isMissing(error)) return emptyResume;
        throw error;
      }
    },
    enabled,
    ...freshServerCheck,
  });

  const educationQuery = useQuery({
    queryKey: [...PROFILE_GATE_QUERY_KEY, userId, "education"],
    queryFn: async () => {
      try {
        return await profileApi.getEducations();
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
    },
    enabled,
    ...freshServerCheck,
  });

  const experiencesQuery = useQuery({
    queryKey: [...PROFILE_GATE_QUERY_KEY, userId, "experience"],
    queryFn: async () => {
      try {
        return await profileApi.getWorkExperiences();
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
    },
    enabled,
    ...freshServerCheck,
  });

  const skillsQuery = useQuery({
    queryKey: ["profileSkills", userId],
    queryFn: async () => {
      try {
        return await profileApi.getMySkills();
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
    },
    enabled,
  });

  const skillTestQuery = useQuery({
    queryKey: ["userSkills", userId],
    queryFn: () => fetchSkillTestSkillNames(userId!),
    enabled,
  });

  const isCheckingProfile =
    enabled &&
    (resumeQuery.isPending ||
      educationQuery.isPending ||
      experiencesQuery.isPending ||
      skillsQuery.isPending ||
      skillTestQuery.isPending);

  const gateFailed =
    resumeQuery.isError ||
    educationQuery.isError ||
    experiencesQuery.isError ||
    skillsQuery.isError ||
    skillTestQuery.isError;

  const hasResume = Boolean(resumeQuery.data?.resume);
  const hasEducation = (educationQuery.data?.length ?? 0) > 0;
  const hasExperience = (experiencesQuery.data?.length ?? 0) > 0;
  const hasSkills =
    (skillsQuery.data?.length ?? 0) > 0 ||
    (skillTestQuery.data?.length ?? 0) > 0;
  const hasProfileData = hasProfileDataForMatching({
    hasResume,
    hasEducation,
    hasExperience,
    hasSkills,
  });

  const showProfileWelcome =
    enabled &&
    !isCheckingProfile &&
    !gateFailed &&
    !hasProfileData;

  return {
    isCheckingProfile,
    showProfileWelcome,
    profileSkills: skillsQuery.data ?? [],
  };
}
