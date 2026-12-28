import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRegistration,
  markCodeSent,
  pendingRegistration,
  rememberRegistration,
  resendDeadline,
  resendVerificationCode,
  secondsRemaining,
} from "./emailVerification";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/api/httpClients", () => ({
  createBreneoApiClient: () => ({ post }),
}));

const user = {
  email: "signup@example.org",
  password: "test-password",
  first_name: "Test",
  last_name: "User",
  phone_number: "+995123456789",
};
const academy = {
  email: user.email,
  password: "academy-password",
  name: "Test Academy",
  phone_number: user.phone_number,
  description: "Courses",
  website: "https://example.org",
};

describe("verification emails", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    post.mockReset().mockResolvedValue({ status: 200 });
  });

  afterEach(() => {
    storage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    ["user", "/api/register/", user],
    ["academy", "/api/academy/register/", academy],
    ["employer", "/api/employer/register/", { ...user, company_name: "Example" }],
  ] as const)("waits 30 seconds and restarts after a %s resend", async (role, endpoint, payload) => {
    if (role === "employer") markCodeSent(role, payload.email);
    else rememberRegistration(payload);
    const deadline = resendDeadline(role, payload.email);
    expect(secondsRemaining(deadline)).toBe(30);
    for (let remaining = 29; remaining > 0; remaining--) {
      vi.advanceTimersByTime(1000);
      expect(secondsRemaining(deadline)).toBe(remaining);
    }
    vi.advanceTimersByTime(999);
    expect(secondsRemaining(deadline)).toBe(1);
    vi.advanceTimersByTime(1);
    expect(secondsRemaining(deadline)).toBe(0);
    expect(post).not.toHaveBeenCalled();

    const saved = role === "employer" ? payload : pendingRegistration(role, payload.email);
    expect(saved).toEqual(payload);
    const result = await resendVerificationCode(role, saved!);
    expect(post).toHaveBeenCalledWith(endpoint, payload, expect.any(Object));
    expect(result.delayed).toBe(false);
    expect(secondsRemaining(resendDeadline(role, payload.email))).toBe(30);
  });

  it("isolates addresses and roles, then clears verified signup details", () => {
    rememberRegistration(academy);
    expect([...storage.values()].join("")).not.toContain(academy.password);
    expect(resendDeadline("user", user.email)).toBe(0);
    expect(pendingRegistration("academy", "other@example.org")).toBeNull();
    rememberRegistration(user);
    clearRegistration("user", user.email);
    expect(resendDeadline("user", user.email)).toBe(0);
    expect(pendingRegistration("user", user.email)).toBeNull();
    expect(sessionStorage.getItem("tempPassword")).toBeNull();
    expect(pendingRegistration("academy", academy.email)).toEqual(academy);
    clearRegistration("academy", academy.email);
    expect(pendingRegistration("academy", academy.email)).toBeNull();
  });

  it("allows a retry after a failed request and waits after a delayed send", async () => {
    post.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ status: 202 });
    await expect(resendVerificationCode("user", user)).rejects.toThrow("offline");
    expect(resendDeadline("user", user.email)).toBe(0);
    const result = await resendVerificationCode("user", user);
    expect(result.delayed).toBe(true);
    expect(secondsRemaining(result.deadline)).toBe(30);
  });
});
