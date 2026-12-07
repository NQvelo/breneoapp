import type { AtomPathItem, ProfessionAtomPath } from "@/api/atoms";

/**
 * Resolves the active playable atom for a profession learning path.
 * Prefers `current_atom_id` when it is not locked, falling back to the
 * first `"available"` atom in the path.
 */
export function resolveCurrentPathAtom(
  path: ProfessionAtomPath | null | undefined,
): AtomPathItem | null {
  if (!path || path.atoms.length === 0) return null;
  if (path.completed_count >= path.total_count) return null;

  const byCurrentId = path.atoms.find(
    (item) => item.id === path.current_atom_id && item.status !== "locked",
  );
  return (
    byCurrentId ??
    path.atoms.find((item) => item.status === "available") ??
    null
  );
}

/**
 * Returns whether the learner is starting a fresh path (`"start"`) or
 * continuing an in-progress path (`"continue"`).
 */
export function resolveFloatingAtomActionMode(
  path: ProfessionAtomPath | null | undefined,
): "start" | "continue" {
  if (path && path.completed_count > 0) {
    return "continue";
  }
  return "start";
}
