import { profileApi } from "@/api/profile";
import { describe, expect, it, vi } from "vitest";
import {
  applyOnboardingAnswers,
  ONBOARDING_PENDING_EMAIL_KEY,
  ONBOARDING_STORAGE_KEY,
  industryYearsForAnswers,
  isMatchingOnboardingSignupEmail,
  jobMatchesOnboardingLocation,
} from "../onboardingAnswers";

describe("onboarding answers", () => {
  it("only matches onboarding answers to the email used during signup", () => {
    expect(
      isMatchingOnboardingSignupEmail("New.User@example.com", "new.user@example.com"),
    ).toBe(true);
    expect(
      isMatchingOnboardingSignupEmail("another@example.com", "new.user@example.com"),
    ).toBe(false);
    expect(
      isMatchingOnboardingSignupEmail("new.user@example.com", null),
    ).toBe(false);
  });

  it("does not save selected onboarding roles as profile skills", async () => {
    const values = new Map<string, string>([
      [
        ONBOARDING_STORAGE_KEY,
        JSON.stringify({
          step: 9,
          roles: ["backend"],
          experience: "starting",
          completed: true,
        }),
      ],
      [ONBOARDING_PENDING_EMAIL_KEY, "new.user@example.com"],
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const addSkill = vi.spyOn(profileApi, "addSkill");

    try {
      await applyOnboardingAnswers("new.user@example.com");

      expect(addSkill).not.toHaveBeenCalled();
      expect(values.has(ONBOARDING_PENDING_EMAIL_KEY)).toBe(false);
      expect(values.has(ONBOARDING_STORAGE_KEY)).toBe(false);
    } finally {
      addSkill.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("maps experience and roles onto industry years", () => {
    expect(industryYearsForAnswers(["react", "product_designer"], "mid")).toEqual({
      technology: 3,
      design: 3,
    });
  });

  it("does not invent industry years for someone just starting", () => {
    expect(industryYearsForAnswers(["react"], "starting")).toEqual({});
  });

  it("matches jobs to the chosen region and ignores the US state of Georgia", () => {
    expect(jobMatchesOnboardingLocation("Georgia", "Tbilisi", "georgia")).toBe(
      true,
    );
    expect(
      jobMatchesOnboardingLocation("United States", "Atlanta, Georgia", "georgia"),
    ).toBe(false);
    expect(jobMatchesOnboardingLocation("Germany", "Berlin", "europe")).toBe(
      true,
    );
    expect(jobMatchesOnboardingLocation("India", "Bengaluru", "asia")).toBe(
      true,
    );
    expect(
      jobMatchesOnboardingLocation("", "Remote · Anywhere in the World", "europe"),
    ).toBe(false);
  });
});
