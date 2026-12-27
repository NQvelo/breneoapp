const ATOM_QUIZ_XP_STORAGE_PREFIX = "breneo:atom-quiz-xp";
export const ATOM_QUIZ_XP_UPDATED_EVENT = "breneo:atom-quiz-xp-updated";

function getStorageKey(userId?: string | number | null): string | null {
  if (userId === undefined || userId === null || userId === "") return null;
  return `${ATOM_QUIZ_XP_STORAGE_PREFIX}_${userId}`;
}

export function readAtomQuizXpMap(
  userId?: string | number | null,
): Record<string, number> {
  if (typeof window === "undefined") return {};
  const key = getStorageKey(userId);
  if (!key) return {};

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    const result: Record<string, number> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([id, value]) => {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
        result[id] = value;
      }
    });
    return result;
  } catch {
    return {};
  }
}

export function getAtomQuizXpTotal(userId?: string | number | null): number {
  const map = readAtomQuizXpMap(userId);
  return Object.values(map).reduce((sum, value) => sum + value, 0);
}

export function recordAtomQuizXp(
  userId: string | number | null | undefined,
  atomId: number,
  xpEarned: number,
): void {
  if (typeof window === "undefined") return;
  const key = getStorageKey(userId);
  if (!key || !Number.isFinite(atomId) || atomId <= 0) return;

  const safeXp = Math.max(0, Math.round(xpEarned));
  const current = readAtomQuizXpMap(userId);
  const atomKey = String(atomId);
  const previous = current[atomKey] ?? 0;
  current[atomKey] = Math.max(previous, safeXp);

  try {
    localStorage.setItem(key, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }

  window.dispatchEvent(new Event(ATOM_QUIZ_XP_UPDATED_EVENT));
}
