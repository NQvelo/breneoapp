import { createBreneoApiClient } from "@/api/httpClients";
import { API_ENDPOINTS } from "./endpoints";

const registrationEndpoints = {
  user: API_ENDPOINTS.AUTH.REGISTER,
  academy: API_ENDPOINTS.ACADEMY.REGISTER,
  employer: API_ENDPOINTS.EMPLOYER.REGISTER,
};

export type VerificationRole = keyof typeof registrationEndpoints;
export type RegistrationCredentials = {
  email: string;
  password: string;
};

type Registration = RegistrationCredentials & (
  | { first_name: string; last_name: string; phone_number: string }
  | { name: string; phone_number: string; description: string; website: string }
);

const cooldownMs = 30_000;

function cooldownKey(role: VerificationRole, email: string) {
  return `verificationSent:${role}:${email.trim().toLowerCase()}`;
}

export function markCodeSent(role: VerificationRole, email: string) {
  const deadline = Date.now() + cooldownMs;
  sessionStorage.setItem(cooldownKey(role, email), String(deadline));
  return deadline;
}

export function resendDeadline(role: VerificationRole, email: string) {
  return Number(sessionStorage.getItem(cooldownKey(role, email))) || 0;
}

export function clearResendDeadline(role: VerificationRole, email: string) {
  sessionStorage.removeItem(cooldownKey(role, email));
}

export function secondsRemaining(deadline: number) {
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

export async function resendVerificationCode(
  role: VerificationRole,
  registration: RegistrationCredentials,
) {
  // Registration endpoints are public and can block on email delivery.
  const { status } = await createBreneoApiClient().post(
    registrationEndpoints[role],
    registration,
    { timeout: 45_000 },
  );
  return {
    deadline: markCodeSent(role, registration.email),
    delayed: status === 202,
  };
}

// Resubmitting a pending signup replaces its fields. Keep the original details,
// but never persist an academy password in storage or browser history.
let academyCredentials: { email: string; password: string } | undefined;

export function rememberRegistration(registration: Registration) {
  const { password, ...details } = registration;
  const role = "first_name" in details ? "user" : "academy";
  if (role === "academy") {
    academyCredentials = { email: details.email, password };
    sessionStorage.setItem("tempAcademyEmail", details.email);
  } else {
    sessionStorage.setItem("tempEmail", details.email);
    sessionStorage.setItem("tempPassword", password);
  }
  sessionStorage.setItem(`pending:${role}`, JSON.stringify(details));
  markCodeSent(role, details.email);
}

export function pendingRegistration(
  role: "user" | "academy",
  email: string,
): Registration | null {
  const saved = sessionStorage.getItem(`pending:${role}`);
  if (!saved) return null;
  try {
    const details = JSON.parse(saved);
    if (details?.email !== email) return null;
    if (role === "user") {
      if (sessionStorage.getItem("tempEmail") !== email) return null;
      return { ...details, password: sessionStorage.getItem("tempPassword") || "" };
    }
    const password = academyCredentials?.email === email ? academyCredentials.password : "";
    return { ...details, password };
  } catch {
    return null;
  }
}

export function clearRegistration(role: "user" | "academy", email: string) {
  clearResendDeadline(role, email);
  const key = role === "academy" ? "tempAcademyEmail" : "tempEmail";
  if (sessionStorage.getItem(key) !== email) return;
  sessionStorage.removeItem(key);
  sessionStorage.removeItem(`pending:${role}`);
  if (role === "academy") academyCredentials = undefined;
  else sessionStorage.removeItem("tempPassword");
}
