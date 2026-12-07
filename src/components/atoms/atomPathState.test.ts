import { describe, expect, it } from "vitest";
import type { ProfessionAtomPath } from "@/api/atoms";
import {
  resolveCurrentPathAtom,
  resolveFloatingAtomActionMode,
} from "./atomPathState";

function makePath(
  overrides: Partial<ProfessionAtomPath> = {},
): ProfessionAtomPath {
  return {
    profession_id: 1,
    profession_title: "Product Design",
    atoms: [
      { id: 10, title: "Intro to UX", sequence_order: 1, status: "available" },
      { id: 11, title: "User Flows", sequence_order: 2, status: "locked" },
    ],
    current_atom_id: 10,
    completed_count: 0,
    total_count: 2,
    ...overrides,
  };
}

describe("resolveCurrentPathAtom", () => {
  it("returns the matching unlocked atom referenced by current_atom_id", () => {
    const path = makePath({
      atoms: [
        { id: 10, title: "Intro to UX", sequence_order: 1, status: "completed" },
        { id: 11, title: "User Flows", sequence_order: 2, status: "available" },
      ],
      current_atom_id: 11,
      completed_count: 1,
    });

    expect(resolveCurrentPathAtom(path)?.id).toBe(11);
  });

  it("ignores current_atom_id if that atom is locked and falls back to available", () => {
    const path = makePath({
      atoms: [
        { id: 10, title: "Intro to UX", sequence_order: 1, status: "available" },
        { id: 11, title: "User Flows", sequence_order: 2, status: "locked" },
      ],
      current_atom_id: 11,
      completed_count: 0,
    });

    expect(resolveCurrentPathAtom(path)?.id).toBe(10);
  });

  it("returns null when all atoms are completed or path is empty", () => {
    expect(
      resolveCurrentPathAtom(
        makePath({
          atoms: [
            { id: 10, title: "Intro to UX", sequence_order: 1, status: "completed" },
            { id: 11, title: "User Flows", sequence_order: 2, status: "completed" },
          ],
          current_atom_id: null,
          completed_count: 2,
          total_count: 2,
        }),
      ),
    ).toBeNull();
    expect(resolveCurrentPathAtom(makePath({ atoms: [], total_count: 0 }))).toBeNull();
    expect(resolveCurrentPathAtom(null)).toBeNull();
  });
});

describe("resolveFloatingAtomActionMode", () => {
  it("returns 'start' when no atoms are completed", () => {
    expect(resolveFloatingAtomActionMode(makePath({ completed_count: 0 }))).toBe(
      "start",
    );
  });

  it("returns 'continue' when at least one atom is completed", () => {
    expect(resolveFloatingAtomActionMode(makePath({ completed_count: 1 }))).toBe(
      "continue",
    );
  });
});
