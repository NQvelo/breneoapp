import { describe, expect, it } from "vitest";
import { hasProfileDataForMatching } from "./useNeedsProfileForMatching";

describe("hasProfileDataForMatching", () => {
  it("counts education as profile data", () => {
    expect(
      hasProfileDataForMatching({
        hasResume: false,
        hasEducation: true,
        hasExperience: false,
        hasSkills: false,
      }),
    ).toBe(true);
  });

  it("returns false when all profile sections are empty", () => {
    expect(
      hasProfileDataForMatching({
        hasResume: false,
        hasEducation: false,
        hasExperience: false,
        hasSkills: false,
      }),
    ).toBe(false);
  });
});
