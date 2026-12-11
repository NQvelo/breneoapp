/**
 * Dev/local proxy for employer jobs (BFF; secret never in browser).
 * - GET /api/industries/ — public → GET aggregator industries (proxied)
 * - GET /api/employer/companies/for-user — JWT → GET aggregator “my companies” (for-user or legacy ?staff_user_id=)
 * - GET /api/employer/companies?search=|name= — JWT → company picker search (new API only)
 * - GET /api/employer/companies/:companyId — JWT → company detail (`companyId` = numeric PK; not public name-based /api/companies/…)
 * - POST /api/employer/staff-memberships — JWT → POST aggregator with profile fields + is_admin (first member forced admin upstream)
 * - PATCH /api/employer/staff-memberships/:membershipId — JWT → PATCH is_admin (?external_user_id=acting admin)
 * - DELETE /api/employer/staff-memberships/:membershipId — JWT → DELETE (?external_user_id=acting admin)
 * - GET /api/employer/companies/:companyId/staff — JWT → GET staff-memberships?company_id=
 * - POST /api/employer/companies/:companyId/members — JWT → same as staff-memberships (`companyId` = numeric PK)
 * - POST /api/employer/companies — JWT → create company; new API: no staff_user_ids in body; BFF POSTs membership after create
 * - PATCH|POST|PUT /api/employer/companies/:companyId — JWT → partial/full update (`companyId` = numeric PK; new API strips staff_user_ids from body)
 *   Upstream path: JOB_AGGREGATOR_COMPANIES_PATH (default /api/employer/companies). Staff link: POST staff-memberships unless JOB_AGGREGATOR_EMBED_STAFF_USER_IDS_IN_COMPANY_BODY=1.
 * - GET /api/employer/jobs — JWT auth → GET aggregator list (?company_id preferred, ?company fallback)
 * - GET /api/employer/jobs/:jobId — JWT → GET aggregator detail (forwards ?company_id; adds from profile if missing)
 * - POST /api/employer/jobs — JWT + profile → POST aggregator create with X-Employer-Key
 *   (optional Gemini: description = short AI summary; aggregator lists use keys Responsibilities,
 *    qualifications per API contract; full_description = full text from employer)
 * - PATCH /api/employer/jobs/:jobId — forwards ?company_id; Gemini when full_description without client bullets
 * - POST /api/employer/jobs/:jobId — same handler as PATCH (for clients that cannot PATCH)
 * - DELETE /api/employer/jobs/:jobId — forwards ?company_id
 * - GET /api/employer/jobs/:jobId/applicants — JWT → GET aggregator /api/jobs/:id/applicants + X-Employer-Key
 * - POST /api/app/jobs/:jobId/apply — JWT → aggregator POST apply + X-Application-Key + applicant profile
 * - POST|DELETE /api/app/jobs/:jobId/save — JWT → aggregator save/unsave
 * - PATCH /api/app/jobs/:jobId/application/status — JWT → update application tracking status
 * - GET /api/app/users/me/applications — JWT → aggregator list (verified X-Breneo-User-Id, page, limit, sort, status)
 * - POST /api/app/jobs/:jobId/application/confirm-external — JWT → confirm submitted external application
 * - DELETE /api/app/jobs/:jobId/application — JWT → aggregator DELETE withdraw
 * - GET /api/app/jobs/:jobId/applicants — employer JWT → aggregator applicants + X-Employer-Key
 * - POST /api/app/jobs/:jobId/applicants/:applicantUserId/cv-view — record/increment CV view
 * - GET /api/app/users/me/cv-views — applicant JWT → list CV views on my profile
 * - PATCH /api/app/users/me/cv-views/:cvViewId — applicant acknowledge CV view
 * - GET /api/app/users/me/external-applications, POST /api/app/jobs/:jobId/external-application —
 *   self-reported applications to fetched jobs (Supabase / file; see externalJobApplications.mjs)
 *
 * Run: node server/employer-jobs-proxy.mjs (see npm run dev).
 *
 * Env (never use VITE_* or NEXT_PUBLIC_* for secrets):
 *   JOB_AGGREGATOR_APPLICATION_KEY — preferred for job-seeker application routes (server-only)
 *   EMPLOYER_POST_SECRET — shared fallback and employer key; must match Django EMPLOYER_POST_SECRET
 *   JOB_AGGREGATOR_EMPLOYER_KEY — alias of EMPLOYER_POST_SECRET
 *   MAIN_API_BASE_URL — main Breneo API (no trailing slash); JWT/profile checks hit …/api/employer/profile/ here (same as VITE_API_BASE_URL)
 *   VITE_API_BASE_URL — optional fallback if MAIN_API_BASE_URL unset (dotenv loads VITE_* for Node in dev)
 *   JOB_AGGREGATOR_BASE_URL — job aggregator origin (employer CRUD, industries, companies search); default breneo-job-aggregator Railway
 *   VITE_JOB_AGGREGATOR_BASE_URL — optional alias (same as frontend config; dotenv loads for Node)
 *   VITE_JOB_API_BASE_URL — optional alias for JOB_AGGREGATOR_BASE_URL (same value; dotenv loads for Node)
 *   JOB_AGGREGATOR_COMPANIES_PATH — upstream companies prefix (default /api/employer/companies on JOB_AGGREGATOR_BASE_URL).
 *   JOB_AGGREGATOR_STAFF_MEMBERSHIPS_PATH — default /api/employer/staff-memberships (no trailing slash on upstream POST URL).
 *   JOB_AGGREGATOR_EMBED_STAFF_USER_IDS_IN_COMPANY_BODY=1 — rare: send staff_user_ids inside company POST/PATCH JSON instead of staff-memberships.
 *   JOB_AGGREGATOR_POST_URL — deprecated fallback; full URL or origin only
 *   EMPLOYER_PROXY_PORT — default 8787 (local dev; ignored when PORT is set)
 *   PORT — set by Railway/Render/Fly; when set, server binds 0.0.0.0 for public access
 *   GEMINI_API_KEY — optional; employer job POST/PATCH runs Gemini to fill responsibilities / qualifications
 *   GEMINI_MODEL — optional Gemini model id (default gemini-flash-latest)
 */
import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";

import { extractJobSectionsFromDescription } from "./geminiJobParser.mjs";
import { resolveJobSectionsAfterAi } from "./jobSectionsDedup.mjs";
import { createDjangoNotification } from "./djangoNotifications.mjs";
import { isFcmConfigured, sendFcmToUser } from "./fcmNotifications.mjs";
import { registerEmployerJoinRequestRoutes } from "./employerJoinRequests.mjs";
import { registerCourseAnalyticsRoutes } from "./courseAnalytics.mjs";
import { registerEmployerMemberInviteRoutes } from "./employerMemberInvites.mjs";
import { registerInterviewRoutes } from "./interviewRoutes.mjs";
import { registerAiChatRoutes } from "./aiChatRoutes.mjs";
import { registerFcmRoutes } from "./fcmRoutes.mjs";
import { registerExternalJobApplicationRoutes } from "./externalJobApplications.mjs";
import {
  dedupeSkillNames,
  scheduleSkillsCatalogSync,
} from "./skillsCatalogSync.mjs";

const hasPlatformPort = Boolean(
  process.env.PORT && String(process.env.PORT).trim() !== "",
);
const PORT = Number(
  hasPlatformPort ? process.env.PORT : process.env.EMPLOYER_PROXY_PORT || 8787,
);
const LISTEN_HOST = hasPlatformPort
  ? "0.0.0.0"
  : process.env.BIND_HOST || "127.0.0.1";

const DEFAULT_AGGREGATOR_BASE_URL =
  "https://breneo-job-aggregator.up.railway.app";

/**
 * All employer job/company/industry upstream calls use this origin + `/api/employer/…`.
 * Priority matches typical .env: server name first, then Vite-prefixed aliases dotenv loads.
 * @returns {{ origin: string, source: string }}
 */
function readAggregatorOriginFromEnv() {
  const entries = [
    ["JOB_AGGREGATOR_BASE_URL", process.env.JOB_AGGREGATOR_BASE_URL],
    ["VITE_JOB_AGGREGATOR_BASE_URL", process.env.VITE_JOB_AGGREGATOR_BASE_URL],
    ["VITE_JOB_API_BASE_URL", process.env.VITE_JOB_API_BASE_URL],
    ["JOB_AGGREGATOR_POST_URL", process.env.JOB_AGGREGATOR_POST_URL],
  ];
  for (const [key, val] of entries) {
    const raw = val?.trim();
    if (!raw) continue;
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      return {
        origin: `${u.origin}`.replace(/\/$/, ""),
        source: key,
      };
    } catch {
      /* try next */
    }
  }
  return {
    origin: DEFAULT_AGGREGATOR_BASE_URL.replace(/\/$/, ""),
    source: "(default breneo-job-aggregator)",
  };
}

/**
 * Breneo API host used only to validate JWT + load `/api/employer/profile/` before forwarding to the job aggregator.
 * Must be the same issuer/login host the SPA uses (`src/api/auth/config.ts`), not JOB_AGGREGATOR_BASE_URL.
 */
function resolveMainApiBaseForBff() {
  const mainOnly = process.env.MAIN_API_BASE_URL?.trim();
  if (mainOnly) {
    try {
      const u = new URL(
        /^https?:\/\//i.test(mainOnly) ? mainOnly : `https://${mainOnly}`,
      );
      return u.origin.replace(/\/$/, "");
    } catch {
      /* fall through */
    }
  }
  // Same-origin Breneo via Vite `/api` → breneo.onrender.com; must run before generic VITE_* so a stale Railway URL in .env does not break JWT checks.
  if (
    String(process.env.VITE_DEV_SAME_ORIGIN_BRENEO_API || "").trim() === "1"
  ) {
    return "https://breneo.onrender.com";
  }
  const fromVite =
    process.env.VITE_BRENEO_API_BASE_URL?.trim() ||
    process.env.VITE_API_BASE_URL?.trim();
  if (fromVite) {
    try {
      const u = new URL(
        /^https?:\/\//i.test(fromVite) ? fromVite : `https://${fromVite}`,
      );
      return u.origin.replace(/\/$/, "");
    } catch {
      /* fall through */
    }
  }
  return "https://web-production-80ed8.up.railway.app".replace(/\/$/, "");
}

const MAIN_API_BASE = resolveMainApiBaseForBff();
const { origin: AGGREGATOR_BASE_URL, source: AGGREGATOR_BASE_SOURCE } =
  readAggregatorOriginFromEnv();

function employerAuthFailureHint(status) {
  if (status !== 401 && status !== 403) return "";
  return (
    ` The BFF validates your token against the main Breneo API (${MAIN_API_BASE}); set MAIN_API_BASE_URL (or VITE_BRENEO_API_BASE_URL / VITE_API_BASE_URL) to match your login host — not the job aggregator. ` +
    `With VITE_DEV_SAME_ORIGIN_BRENEO_API=1, the proxy defaults to https://breneo.onrender.com (same as Vite’s /api proxy). ` +
    `Employer routes are then forwarded to ${AGGREGATOR_BASE_URL}.`
  );
}
const AGGREGATOR_EMPLOYER_JOBS_URL = `${AGGREGATOR_BASE_URL}/api/employer/jobs`;
const AGGREGATOR_INDUSTRIES_URL = `${AGGREGATOR_BASE_URL}/api/industries/`;

const COMPANIES_PATH_RAW = (
  process.env.JOB_AGGREGATOR_COMPANIES_PATH || "/api/employer/companies"
).trim();
const COMPANIES_PATH_NORM = COMPANIES_PATH_RAW.startsWith("/")
  ? COMPANIES_PATH_RAW
  : `/${COMPANIES_PATH_RAW}`;
const AGGREGATOR_COMPANIES_ROOT =
  `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}${COMPANIES_PATH_NORM}`.replace(
    /\/$/,
    "",
  );
/** Legacy list/detail query shapes (e.g. staff_user_id on GET). */
const COMPANIES_API_LEGACY = COMPANIES_PATH_NORM.includes("employer/companies");

/** When true, POST/PATCH company JSON includes staff_user_ids (old aggregator). Default: false — create uses POST staff-memberships after company row is created. */
const EMBED_STAFF_USER_IDS_IN_COMPANY_BODY =
  String(
    process.env.JOB_AGGREGATOR_EMBED_STAFF_USER_IDS_IN_COMPANY_BODY || "",
  ).trim() === "1";

const STAFF_MEM_PATH_RAW = (
  process.env.JOB_AGGREGATOR_STAFF_MEMBERSHIPS_PATH ||
  "/api/employer/staff-memberships"
).trim();
const STAFF_MEM_PATH_NORM = STAFF_MEM_PATH_RAW.startsWith("/")
  ? STAFF_MEM_PATH_RAW
  : `/${STAFF_MEM_PATH_RAW}`;
const AGGREGATOR_STAFF_MEMBERSHIPS_ROOT =
  `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}${STAFF_MEM_PATH_NORM}`.replace(
    /\/$/,
    "",
  );

/**
 * Job detail path (no trailing slash). With `AGGREGATOR_JOB_DETAIL_COMPANY_QUERY=1`, the BFF appends
 * `?company_id=` so upstream matches e.g. `…/api/employer/jobs/5854?company_id=31` (slash before `?` breaks some Railway builds).
 * @param {string} encodedJobId result of encodeURIComponent(jobId)
 */
function aggregatorJobDetailUrl(encodedJobId) {
  const root = AGGREGATOR_EMPLOYER_JOBS_URL.replace(/\/$/, "");
  return `${root}/${encodedJobId}`;
}
/** Same secret as Django EMPLOYER_POST_SECRET (application + employer upstream headers). */
const AGGREGATOR_KEY = (
  process.env.EMPLOYER_POST_SECRET ||
  process.env.JOB_AGGREGATOR_EMPLOYER_KEY ||
  ""
).trim();
const AGGREGATOR_APPLICATION_KEY = (
  process.env.JOB_AGGREGATOR_APPLICATION_KEY || AGGREGATOR_KEY
).trim();

if (!AGGREGATOR_KEY) {
  console.warn(
    "[employer-jobs-proxy] EMPLOYER_POST_SECRET (or JOB_AGGREGATOR_EMPLOYER_KEY) is missing — employer POST routes and job application routes without JOB_AGGREGATOR_APPLICATION_KEY return 500. Configure server-side.",
  );
}
if (!AGGREGATOR_APPLICATION_KEY) {
  console.warn(
    "[employer-jobs-proxy] JOB_AGGREGATOR_APPLICATION_KEY is missing — job application routes return 500. Configure it server-side.",
  );
}

if (!process.env.GEMINI_API_KEY?.trim()) {
  console.log(
    "[employer-jobs-proxy] GEMINI_API_KEY not set — Gemini job parsing is off. Add GEMINI_API_KEY to .env (or Railway) and restart.",
  );
}

const ALLOWED_WORK_MODES = new Set([
  "remote",
  "hybrid",
  "onsite",
  "on-site",
  "unknown",
]);

/** Job-aggregator JSON keys for list fields (must match backend API). */
const AGG_FIELD_RESPONSIBILITIES = "Responsibilities";
const AGG_FIELD_QUALIFICATIONS = "qualifications";
/** Aggregator job-details + search use `skills_required` (not `required_skills`). */
const AGG_FIELD_SKILLS_REQUIRED = "skills_required";
const AGG_FIELD_SKILLS_PREFERRED = "skills_preferred";

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function hasBodyResponsibilities(body) {
  return (
    Object.prototype.hasOwnProperty.call(body || {}, "responsibilities") ||
    Object.prototype.hasOwnProperty.call(body || {}, "Responsibilities")
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function hasBodyQualifications(body) {
  return (
    Object.prototype.hasOwnProperty.call(body || {}, "qualifications") ||
    Object.prototype.hasOwnProperty.call(body || {}, "Qualifications")
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function hasBodyRequiredSkills(body) {
  return (
    Object.prototype.hasOwnProperty.call(body || {}, "required_skills") ||
    Object.prototype.hasOwnProperty.call(body || {}, "skills_required") ||
    Object.prototype.hasOwnProperty.call(body || {}, "skills")
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function hasBodyPreferredSkills(body) {
  return (
    Object.prototype.hasOwnProperty.call(body || {}, "skills_preferred") ||
    Object.prototype.hasOwnProperty.call(body || {}, "skillsPreferred") ||
    Object.prototype.hasOwnProperty.call(body || {}, "preferred_skills")
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function getBodyRequiredSkills(body) {
  if (Object.prototype.hasOwnProperty.call(body || {}, "required_skills")) {
    return /** @type {unknown} */ (body.required_skills);
  }
  if (Object.prototype.hasOwnProperty.call(body || {}, "skills_required")) {
    return /** @type {unknown} */ (body.skills_required);
  }
  if (Object.prototype.hasOwnProperty.call(body || {}, "skills")) {
    return /** @type {unknown} */ (body.skills);
  }
  return [];
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function getBodyPreferredSkills(body) {
  if (Object.prototype.hasOwnProperty.call(body || {}, "skills_preferred")) {
    return /** @type {unknown} */ (body.skills_preferred);
  }
  if (Object.prototype.hasOwnProperty.call(body || {}, "skillsPreferred")) {
    return /** @type {unknown} */ (body.skillsPreferred);
  }
  if (Object.prototype.hasOwnProperty.call(body || {}, "preferred_skills")) {
    return /** @type {unknown} */ (body.preferred_skills);
  }
  return [];
}

/**
 * @param {Record<string, unknown>} payload
 * @param {string[]} skills
 */
function setAggregatorSkillsPreferred(payload, skills) {
  payload[AGG_FIELD_SKILLS_PREFERRED] = skills;
  payload.skillsPreferred = skills;
}

/**
 * @param {Record<string, unknown>} payload
 * @param {string[]} skills
 */
function setAggregatorSkillsRequired(payload, skills) {
  payload[AGG_FIELD_SKILLS_REQUIRED] = skills;
  // Some aggregator handlers accept either key on PATCH.
  payload.required_skills = skills;
}

/**
 * Apply employer skill chips without touching description / bullet sections.
 * @param {Record<string, unknown>} payload
 * @param {Record<string, unknown>} body
 */
function applyClientRequiredSkills(payload, body) {
  if (!hasBodyRequiredSkills(body)) return;
  setAggregatorSkillsRequired(
    payload,
    normalizeBodyStringArrayInput(getBodyRequiredSkills(body), 12),
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function getBodyResponsibilities(body) {
  if (Object.prototype.hasOwnProperty.call(body || {}, "responsibilities")) {
    return /** @type {unknown} */ (body.responsibilities);
  }
  if (Object.prototype.hasOwnProperty.call(body || {}, "Responsibilities")) {
    return /** @type {unknown} */ (body.Responsibilities);
  }
  return undefined;
}

/**
 * @param {Record<string, unknown> | null | undefined} body
 */
function getBodyQualifications(body) {
  if (Object.prototype.hasOwnProperty.call(body || {}, "qualifications")) {
    return /** @type {unknown} */ (body.qualifications);
  }
  if (Object.prototype.hasOwnProperty.call(body || {}, "Qualifications")) {
    return /** @type {unknown} */ (body.Qualifications);
  }
  return undefined;
}

const app = express();
app.use(cors({ origin: true, credentials: true }));
const jsonBodyParser = express.json({ limit: "2mb" });
app.use((req, res, next) => {
  const isInterviewAudioUpload =
    req.method === "POST" &&
    /\/api\/v1\/interview\/(?:submit-audio|transcribe)\//i.test(
      String(req.originalUrl || req.url || ""),
    );
  if (isInterviewAudioUpload) return next();
  return jsonBodyParser(req, res, next);
});

/** Railway / load-balancer health checks (BFF-only or production.mjs mount). */
app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "employer-jobs-proxy" });
});
app.get("/health/", (_req, res) => {
  res.status(200).json({ ok: true, service: "employer-jobs-proxy" });
});

/** Multipart: buffer before `fetch` to upstream — streaming `IncomingMessage` as `fetch` body + `duplex` often drops the connection in Node. */
const MULTIPART_BODY_MAX_BYTES = 12 * 1024 * 1024;

/**
 * @param {import("http").IncomingMessage} req
 * @param {number} maxBytes
 * @returns {Promise<Buffer>}
 */
async function readRequestBodyIntoBuffer(
  req,
  maxBytes = MULTIPART_BODY_MAX_BYTES,
) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const err = new Error("Request body too large");
      /** @type {Error & { code?: string }} */ (err).code = "PAYLOAD_TOO_LARGE";
      throw err;
    }
    chunks.push(buf);
  }
  return chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0);
}

function normalizeWorkMode(raw) {
  if (raw == null || raw === "") return "unknown";
  const s = String(raw).trim();
  const lower = s.toLowerCase();
  if (ALLOWED_WORK_MODES.has(s)) return s;
  if (ALLOWED_WORK_MODES.has(lower)) return lower;
  if (lower === "on site" || lower === "on_site") return "on-site";
  return "unknown";
}

/**
 * PATCH body: JSON arrays of strings (from employer dashboard).
 * @param {unknown} val
 * @param {number} max
 * @returns {string[]}
 */
function normalizeBodyStringArrayInput(val, max = 6) {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x ?? "").trim())
    .filter(Boolean)
    .slice(0, max);
}

function validateApplyUrl(raw) {
  if (raw == null || String(raw).trim() === "") {
    return { ok: true, url: null };
  }
  const t = String(raw).trim();
  try {
    const u = new URL(
      t.startsWith("http://") || t.startsWith("https://") ? t : `https://${t}`,
    );
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      return { ok: false, error: "apply_url must use http or https" };
    }
    return { ok: true, url: u.toString() };
  } catch {
    return { ok: false, error: "Invalid apply_url" };
  }
}

/**
 * Same company name fields as `normalizeEmployerProfile` in src/api/employer/profile.ts (no first_name).
 * @param {Record<string, unknown>} profile
 */
function extractCompanyNameFromBreneoProfile(profile) {
  if (!profile || typeof profile !== "object") return "";
  const o = profile;
  const rs = (v) => (v == null ? "" : String(v).trim());
  let companyName = rs(o.company_name);
  if (
    !companyName &&
    o.company &&
    typeof o.company === "object" &&
    !Array.isArray(o.company)
  ) {
    companyName = rs(/** @type {Record<string, unknown>} */ (o.company).name);
  }
  if (!companyName) companyName = rs(o.name);
  return companyName;
}

/**
 * @param {Record<string, unknown>} profile
 */
function extractCompanyIdFromBreneoProfile(profile) {
  if (!profile || typeof profile !== "object") return "";
  if (profile.company_id != null && String(profile.company_id).trim() !== "") {
    return String(profile.company_id).trim();
  }
  if (
    profile.company &&
    typeof profile.company === "object" &&
    /** @type {Record<string, unknown>} */ (profile.company).id != null
  ) {
    return String(
      /** @type {Record<string, unknown>} */ (profile.company).id,
    ).trim();
  }
  return "";
}

/** Matches client `unwrapCompanies` / DRF list shapes. */
function unwrapAggregatorCompanyList(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];
  const o = /** @type {Record<string, unknown>} */ (data);
  for (const key of ["results", "companies", "data", "items"]) {
    const v = o[key];
    if (Array.isArray(v)) return v;
  }
  const inner = o.data;
  if (inner && typeof inner === "object") {
    const d = /** @type {Record<string, unknown>} */ (inner);
    if (Array.isArray(d.results)) return d.results;
    if (Array.isArray(d.data)) return d.data;
  }
  return [];
}

/**
 * Same source as SPA `resolveEmployerJobsCompanyFilter` → `fetchEmployerAggregatorCompanies`.
 * @param {string} userId
 * @returns {Promise<{ id: string; name: string } | null>}
 */
async function fetchAggregatorFirstCompanyForUser(userId) {
  if (!userId || !AGGREGATOR_KEY) return null;
  const root = AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, "");
  let listUrl;
  if (COMPANIES_API_LEGACY) {
    listUrl = new URL(root);
    listUrl.searchParams.set("staff_user_id", userId);
  } else {
    listUrl = new URL(`${root}/for-user`);
    listUrl.searchParams.set("external_user_id", userId);
  }
  try {
    const upstream = await fetch(listUrl.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      return null;
    }
    if (!upstream.ok) return null;
    const list = unwrapAggregatorCompanyList(data);
    const first = list[0];
    if (!first || typeof first !== "object") return null;
    const row = /** @type {Record<string, unknown>} */ (first);
    const id = row.id != null ? String(row.id).trim() : "";
    const name = row.name != null ? String(row.name).trim() : "";
    if (!id && !name) return null;
    return { id, name };
  } catch {
    return null;
  }
}

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @returns {Promise<{ auth: string; company: string; companyId: string } | null>}
 */
async function requireEmployerCompany(req, res) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    res.status(401).json({ detail: "Authentication required" });
    return null;
  }

  const profRes = await fetch(`${MAIN_API_BASE}/api/employer/profile/`, {
    headers: {
      Authorization: auth,
      Accept: "application/json",
    },
  });

  if (!profRes.ok) {
    res.status(401).json({
      detail: `Employer authentication failed (${profRes.status}).${employerAuthFailureHint(profRes.status)}`,
    });
    return null;
  }

  const profile = /** @type {Record<string, unknown>} */ (await profRes.json());
  /** Company for jobs — same fields as SPA normalizeEmployerProfile; never first_name. */
  let company = extractCompanyNameFromBreneoProfile(profile);
  let companyId = extractCompanyIdFromBreneoProfile(profile);

  const userId =
    extractStaffUserIdFromEmployerProfile(profile) ||
    extractUserIdFromBearerJwt(auth);

  // Job aggregator list/create use `GET|POST …/api/employer/jobs?company_id=<id>` on Railway;
  // that id must be the directory company id from the aggregator, not only Breneo's FK.
  if (userId) {
    const agg = await fetchAggregatorFirstCompanyForUser(userId);
    if (agg) {
      if (agg.name) company = agg.name;
      if (agg.id) companyId = agg.id;
    }
  }

  if (!company) {
    res.status(400).json({
      detail:
        "Company name is missing. Set it on your employer profile or link a company on the job directory.",
    });
    return null;
  }

  return { auth, company, companyId };
}

/**
 * Breneo user id for aggregator `staff_user_id` / `staff_user_ids` (from employer profile JSON).
 * @param {Record<string, unknown>} profile
 * @returns {string | null}
 */
function extractStaffUserIdFromEmployerProfile(profile) {
  if (!profile || typeof profile !== "object") return null;
  const u = profile.user;
  if (u != null && typeof u === "object" && !Array.isArray(u)) {
    const uo = /** @type {Record<string, unknown>} */ (u);
    const id = uo.id ?? uo.pk;
    if (id != null && String(id).trim() !== "") return String(id).trim();
  }
  if (typeof u === "number" || typeof u === "string") {
    const s = String(u).trim();
    if (s) return s;
  }
  for (const key of ["user_id", "owner_id", "account_id", "breneo_user_id"]) {
    const v = profile[key];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  const account = profile.account;
  if (
    account != null &&
    typeof account === "object" &&
    !Array.isArray(account)
  ) {
    const aid = /** @type {Record<string, unknown>} */ (account).id;
    if (aid != null && String(aid).trim() !== "") return String(aid).trim();
  }
  return null;
}

/**
 * Fallback: read user id from JWT payload (Breneo often omits nested `user` on GET profile).
 * @param {string} authHeader Authorization: Bearer …
 * @returns {string | null}
 */
function extractUserIdFromBearerJwt(authHeader) {
  if (!authHeader || typeof authHeader !== "string") return null;
  const m = authHeader.match(/^Bearer\s+(\S+)/i);
  if (!m) return null;
  const token = m[1];
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const json = Buffer.from(b64 + pad, "base64").toString("utf8");
    const payload = JSON.parse(json);
    const id =
      payload.user_id ??
      payload.sub ??
      payload.id ??
      payload.userId ??
      payload.uid;
    if (id != null && String(id).trim() !== "") return String(id).trim();
  } catch {
    return null;
  }
  return null;
}

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @returns {Promise<{ auth: string; userId: string; email: string; firstName: string; lastName: string } | null>}
 */
async function requireEmployerAuth(req, res) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    res.status(401).json({ detail: "Authentication required" });
    return null;
  }

  const profRes = await fetch(`${MAIN_API_BASE}/api/employer/profile/`, {
    headers: {
      Authorization: auth,
      Accept: "application/json",
    },
  });

  if (!profRes.ok) {
    res.status(401).json({
      detail: `Employer authentication failed (${profRes.status}).${employerAuthFailureHint(profRes.status)}`,
    });
    return null;
  }

  const profile = await profRes.json();
  let userId = extractStaffUserIdFromEmployerProfile(
    /** @type {Record<string, unknown>} */ (profile),
  );
  if (!userId) {
    userId = extractUserIdFromBearerJwt(auth);
  }
  if (!userId) {
    res.status(400).json({
      detail:
        "Could not resolve Breneo user id from employer profile or JWT. Ensure MAIN_API_BASE_URL matches your Breneo API and the token is a valid employer access token.",
    });
    return null;
  }

  const person = extractApplicantProfileFromBreneoProfile(
    /** @type {Record<string, unknown>} */ (profile),
    auth,
  );

  return {
    auth,
    userId,
    email: person.email,
    firstName: person.firstName,
    lastName: person.lastName,
  };
}

/**
 * @param {number} companyId
 * @param {{ userId: string; email?: string; firstName?: string; lastName?: string }} ctx
 * @param {Record<string, unknown>} [extra]
 */
function normalizeStaffMembershipStatus(raw) {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (s === "panding" || s === "pending") return "pending";
  if (s === "admin") return "admin";
  if (s === "member") return "member";
  return "";
}

function membershipStatusFromRow(row) {
  if (!row || typeof row !== "object") return "";
  const r = row;
  const fromStatus = normalizeStaffMembershipStatus(r.status);
  if (fromStatus) return fromStatus;
  if (Boolean(r.is_admin)) return "admin";
  return "member";
}

function isActiveStaffMembershipRow(row) {
  const status = membershipStatusFromRow(row);
  return status === "member" || status === "admin";
}

function isPendingStaffMembershipRow(row) {
  return membershipStatusFromRow(row) === "pending";
}

function buildStaffMembershipBody(companyId, ctx, extra = {}) {
  const body = {
    company_id: companyId,
    external_user_id: String(ctx.userId),
    external_user_email: ctx.email ?? "",
    external_user_name: ctx.firstName ?? "",
    external_user_surname: ctx.lastName ?? "",
    is_admin: false,
    ...extra,
  };
  const status = normalizeStaffMembershipStatus(body.status);
  if (status) {
    body.status = status;
    if (status === "admin") body.is_admin = true;
    if (status === "pending") body.is_admin = false;
  }
  return body;
}

/**
 * Job seeker auth: validate Breneo JWT on MAIN_API /api/profile/ (not employer profile).
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @returns {Promise<{ auth: string; userId: string; email: string; firstName: string; lastName: string } | null>}
 */
async function requireUserAuth(req, res) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication credentials were not provided.",
      data: null,
      error: "not_authenticated",
    });
    return null;
  }

  const profRes = await fetch(`${MAIN_API_BASE}/api/profile/`, {
    headers: {
      Authorization: auth,
      Accept: "application/json",
    },
  });

  if (!profRes.ok) {
    res.status(401).json({
      success: false,
      message: `Authentication failed (${profRes.status}).${employerAuthFailureHint(profRes.status)}`,
      data: null,
      error: "not_authenticated",
    });
    return null;
  }

  const profile = await profRes.json();
  let userId = extractStaffUserIdFromEmployerProfile(
    /** @type {Record<string, unknown>} */ (profile),
  );
  if (!userId) {
    userId = extractUserIdFromBearerJwt(auth);
  }
  if (!userId) {
    res.status(400).json({
      success: false,
      message:
        "Could not resolve Breneo user id from profile or JWT. Ensure MAIN_API_BASE_URL matches your login host.",
      data: null,
      error: "invalid_user",
    });
    return null;
  }

  const applicant = extractApplicantProfileFromBreneoProfile(
    /** @type {Record<string, unknown>} */ (profile),
    auth,
  );
  if (String(process.env.EMPLOYER_PROXY_DEBUG || "").trim() === "1") {
    console.log("[employer-jobs-proxy] job seeker session:", {
      userId,
      email: applicant.email,
      firstName: applicant.firstName,
      lastName: applicant.lastName,
    });
  }
  return {
    auth,
    userId,
    email: applicant.email,
    firstName: applicant.firstName,
    lastName: applicant.lastName,
  };
}

/**
 * @param {Record<string, unknown>} profile Breneo GET /api/profile/ JSON
 * @param {string} authHeader Authorization: Bearer …
 */
function extractApplicantProfileFromBreneoProfile(profile, authHeader) {
  const readStr = (v) =>
    typeof v === "string" ? v.trim() : v != null ? String(v).trim() : "";

  const fromObj = (o) => ({
    firstName:
      readStr(o.first_name) ||
      readStr(o.firstName) ||
      readStr(o.given_name) ||
      readStr(o.name),
    lastName:
      readStr(o.last_name) ||
      readStr(o.lastName) ||
      readStr(o.surname) ||
      readStr(o.family_name),
    email: readStr(o.email) || readStr(o.user_email),
  });

  let { firstName, lastName, email } = fromObj(profile);
  const u = profile.user;
  if (u != null && typeof u === "object" && !Array.isArray(u)) {
    const inner = fromObj(/** @type {Record<string, unknown>} */ (u));
    if (!firstName) firstName = inner.firstName;
    if (!lastName) lastName = inner.lastName;
    if (!email) email = inner.email;
  }

  if (!email && authHeader) {
    try {
      const m = authHeader.match(/^Bearer\s+(\S+)/i);
      if (m) {
        const parts = m[1].split(".");
        if (parts.length >= 2) {
          const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
          const pad = "=".repeat((4 - (b64.length % 4)) % 4);
          const payload = JSON.parse(
            Buffer.from(b64 + pad, "base64").toString("utf8"),
          );
          for (const key of ["email", "user_email", "username"]) {
            const v = payload[key];
            if (typeof v === "string" && v.includes("@") && v.trim()) {
              email = v.trim().toLowerCase();
              break;
            }
          }
          if (!firstName) {
            firstName =
              readStr(payload.first_name) ||
              readStr(payload.firstName) ||
              readStr(payload.name) ||
              "";
          }
          if (!lastName) {
            lastName =
              readStr(payload.last_name) ||
              readStr(payload.lastName) ||
              readStr(payload.surname) ||
              "";
          }
        }
      }
    } catch {
      /* ignore */
    }
  }

  return {
    email: email || "",
    firstName: firstName || "",
    lastName: lastName || "",
  };
}

/**
 * Normalize aggregator JSON to SPA contract: { success, message, data, error? }.
 * @param {string} text
 * @param {number} status
 * @param {boolean} ok
 */
function normalizeAppBffJson(text, status, ok) {
  let raw = {};
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    return {
      success: false,
      message: "Invalid response from job aggregator",
      data: null,
      error: "bad_gateway",
      httpStatus: 502,
    };
  }
  if (raw && typeof raw === "object" && "success" in raw) {
    return {
      success: Boolean(raw.success),
      message:
        typeof raw.message === "string"
          ? raw.message
          : ok
            ? ""
            : "Request failed",
      data: raw.data ?? null,
      error: typeof raw.error === "string" ? raw.error : undefined,
      httpStatus: status,
    };
  }
  if (ok) {
    return {
      success: true,
      message: "",
      data: raw,
      httpStatus: status,
    };
  }
  const msg =
    (typeof raw.detail === "string" && raw.detail) ||
    (typeof raw.message === "string" && raw.message) ||
    `Request failed (${status})`;
  return {
    success: false,
    message: msg,
    data: null,
    error: typeof raw.error === "string" ? raw.error : "upstream_error",
    httpStatus: status,
  };
}

/**
 * Job seeker application routes: Breneo JWT → aggregator with X-Application-Key + applicant profile.
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {{ method: string; upstreamPath: string; queryMode?: "applications" | "withdraw" | "none"; bodyMode?: "status" }} opts
 */
async function forwardAppJobApplication(req, res, opts) {
  const ctx = await requireUserAuth(req, res);
  if (!ctx) return;

  if (!AGGREGATOR_APPLICATION_KEY) {
    return res.status(500).json({
      success: false,
      message:
        "JOB_AGGREGATOR_APPLICATION_KEY is not set. Add it to the server environment and restart the BFF.",
      data: null,
      error: "server_config",
    });
  }

  const upstreamUrl = new URL(
    `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}${opts.upstreamPath}`,
  );

  if (opts.queryMode === "applications") {
    upstreamUrl.searchParams.set(
      "page",
      String(req.query.page ?? "1").trim() || "1",
    );
    upstreamUrl.searchParams.set(
      "limit",
      String(req.query.limit ?? "20").trim() || "20",
    );
    upstreamUrl.searchParams.set(
      "sort",
      String(req.query.sort ?? "-applied_at").trim() || "-applied_at",
    );
    const status = String(req.query.status ?? "").trim();
    if (["saved", "applied", "in_review", "interview", "done"].includes(status)) {
      upstreamUrl.searchParams.set("status", status);
    }
  } else if (opts.queryMode === "withdraw") {
    upstreamUrl.searchParams.set("external_user_id", ctx.userId);
  }

  /** @type {RequestInit} */
  const fetchInit = {
    method: opts.method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Application-Key": AGGREGATOR_APPLICATION_KEY,
      "X-Breneo-User-Id": String(ctx.userId),
    },
  };

  if (opts.bodyMode === "status") {
    const status = String(req.body?.status ?? "").trim();
    if (!["saved", "applied", "in_review", "interview", "done"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application status.",
        data: null,
        error: "invalid_status",
      });
    }
    fetchInit.body = JSON.stringify({
      external_user_id: String(ctx.userId),
      status,
    });
  } else if (opts.method === "POST") {
    const applyBody = {
      external_user_id: String(ctx.userId),
      external_user_email: ctx.email ?? "",
      external_user_name: ctx.firstName ?? "",
      external_user_surname: ctx.lastName ?? "",
    };
    fetchInit.body = JSON.stringify(applyBody);
    if (String(process.env.EMPLOYER_PROXY_DEBUG || "").trim() === "1") {
      console.log("[employer-jobs-proxy] POST apply upstream body:", applyBody);
    }
  }

  const upstream = await fetch(upstreamUrl.toString(), fetchInit);
  const text = await upstream.text();
  const normalized = normalizeAppBffJson(text, upstream.status, upstream.ok);
  return res.status(normalized.httpStatus).json({
    success: normalized.success,
    message: normalized.message,
    data: normalized.data,
    ...(normalized.error ? { error: normalized.error } : {}),
  });
}

/**
 * Upstream URL for one job (GET/PATCH/DELETE detail). Auth: `X-Employer-Key`.
 * Set AGGREGATOR_JOB_DETAIL_COMPANY_QUERY=1 to append `?company_id=` (required on breneo-job-aggregator
 * employer job detail). Path has no trailing slash so the final URL is `…/jobs/{id}?company_id=…`.
 * @param {string} jobId
 * @param {import("express").Request} req
 * @param {{ companyId?: string }} ctx
 */
/**
 * @param {{ companyId?: string; company?: string }} ctx
 * @param {{ query?: Record<string, unknown> }} [req]
 */
function employerJobsCollectionUpstreamUrl(ctx, req = { query: {} }) {
  const url = new URL(AGGREGATOR_EMPLOYER_JOBS_URL);
  const ctxId = ctx.companyId ? String(ctx.companyId).trim() : "";
  const fromQuery = String(req.query?.company_id || "").trim();
  if (ctxId) {
    url.searchParams.set("company_id", ctxId);
  } else if (fromQuery) {
    url.searchParams.set("company_id", fromQuery);
  } else if (ctx.company) {
    url.searchParams.set("company", ctx.company);
  }
  return url.toString();
}

/**
 * @param {unknown} data
 * @returns {string | null}
 */
function extractAggregatorJobId(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = /** @type {Record<string, unknown>} */ (data);
  const id = row.id ?? row.pk ?? row.job_id;
  return id != null && String(id).trim() !== "" ? String(id).trim() : null;
}

/**
 * @param {unknown} data
 * @returns {string | null}
 */
function extractAggregatorCompanyIdFromJob(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = /** @type {Record<string, unknown>} */ (data);
  const company = row.company;
  if (
    company != null &&
    typeof company === "object" &&
    !Array.isArray(company)
  ) {
    const id = /** @type {Record<string, unknown>} */ (company).id;
    return id != null && String(id).trim() !== "" ? String(id).trim() : null;
  }
  return null;
}

/**
 * Aggregator POST create persists city but drops country; follow-up PATCH fixes it.
 * @param {string} jobId
 * @param {{ companyId?: string }} ctx
 * @param {string} country
 */
async function patchAggregatorJobCountryAfterCreate(jobId, ctx, country) {
  const trimmed = String(country || "").trim();
  if (!trimmed) return { ok: true, data: null };

  const upstreamUrl = jobDetailUpstreamUrl(jobId, { query: {} }, ctx);
  const patchBody = { country: trimmed, location_country: trimmed };
  const upstream = await fetch(upstreamUrl, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "X-Employer-Key": AGGREGATOR_KEY,
    },
    body: JSON.stringify(patchBody),
  });

  const text = await upstream.text();
  const data = parseUpstreamJson(text);
  if (!upstream.ok) {
    console.warn(
      "[employer-jobs-proxy] post-create country PATCH failed:",
      upstream.status,
      text.slice(0, 200),
    );
    return { ok: false, data };
  }
  return { ok: true, data };
}

function jobDetailUpstreamUrl(jobId, req, ctx) {
  const id = encodeURIComponent(String(jobId || "").trim());
  const base = aggregatorJobDetailUrl(id);
  const legacyQuery =
    String(process.env.AGGREGATOR_JOB_DETAIL_COMPANY_QUERY || "").trim() ===
    "1";
  if (!legacyQuery) {
    return base;
  }
  const u = new URL(base);
  const fromQuery = String(req.query.company_id || "").trim();
  const ctxId = ctx.companyId ? String(ctx.companyId).trim() : "";
  if (ctxId) {
    u.searchParams.set("company_id", ctxId);
  } else if (fromQuery) {
    u.searchParams.set("company_id", fromQuery);
  }
  return u.toString();
}

/**
 * Parse aggregator JSON. HTML/plain error pages are not JSON — forward upstream status instead of 502.
 * @param {string} text
 * @param {number} upstreamStatus
 * @param {boolean} upstreamOk
 * @returns {{ ok: true, data: unknown } | { ok: false, status: number, detail: string }}
 */
function parseAggregatorJsonResponse(text, upstreamStatus, upstreamOk) {
  const trimmed = String(text ?? "")
    .replace(/^\uFEFF/, "")
    .trim();
  if (!trimmed) {
    return { ok: true, data: {} };
  }
  try {
    return { ok: true, data: JSON.parse(trimmed) };
  } catch {
    const snippet = trimmed.slice(0, 2000);
    if (!upstreamOk) {
      return {
        ok: false,
        status: upstreamStatus,
        detail: snippet || "Aggregator error",
      };
    }
    console.error(
      "[employer-jobs-proxy] aggregator returned non-JSON (status ok)",
      upstreamStatus,
      snippet.slice(0, 400),
    );
    return {
      ok: false,
      status: 502,
      detail: "Invalid response from job aggregator",
    };
  }
}

/**
 * Public read-only industries list (proxied so the browser never calls Railway with secrets).
 */
async function handleIndustriesList(req, res) {
  try {
    const headers = { Accept: "application/json" };
    if (AGGREGATOR_KEY) {
      headers["X-Employer-Key"] = AGGREGATOR_KEY;
    }
    const upstream = await fetch(AGGREGATOR_INDUSTRIES_URL, { headers });
    const text = await upstream.text();
    let data;
    try {
      data = text ? JSON.parse(text) : [];
    } catch {
      return res
        .status(502)
        .json({ detail: "Invalid response from job aggregator" });
    }
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator industries error" },
        );
    }
    return res.status(200).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

/**
 * @param {unknown} data
 * @returns {string}
 */
function extractCompanyIdFromUpstreamCreate(data) {
  if (!data || typeof data !== "object") return "";
  const o = /** @type {Record<string, unknown>} */ (data);
  const id = o.id ?? o.pk ?? o.company_id;
  if (id != null && String(id).trim() !== "") return String(id).trim();
  return "";
}

/**
 * @param {import("express").Request} req
 * @param {{ userId: string }} ctx
 */
function prepareEmployerCompanyPayloadLegacy(req, ctx) {
  const rawBody =
    req.body && typeof req.body === "object" && !Array.isArray(req.body)
      ? /** @type {Record<string, unknown>} */ ({ ...req.body })
      : {};
  delete rawBody.company_id;
  const idsRaw = rawBody.staff_user_ids;
  const ids = Array.isArray(idsRaw)
    ? idsRaw.map((x) => String(x ?? "").trim()).filter(Boolean)
    : [];
  if (!ids.includes(ctx.userId)) {
    rawBody.staff_user_ids = [...ids, ctx.userId];
  } else {
    rawBody.staff_user_ids = ids;
  }
  return rawBody;
}

/**
 * Strip staff_user_ids (memberships are separate on new API).
 * @param {import("express").Request} req
 */
function prepareEmployerCompanyPayloadNew(req) {
  const rawBody =
    req.body && typeof req.body === "object" && !Array.isArray(req.body)
      ? /** @type {Record<string, unknown>} */ ({ ...req.body })
      : {};
  delete rawBody.company_id;
  delete rawBody.staff_user_ids;
  return rawBody;
}

/**
 * Django often returns 400 + non_field_errors for unique (company_id, external_user_id), not 409.
 * @param {number} status
 * @param {unknown} data
 */
function isDuplicateStaffMembershipResponse(status, data) {
  if (status === 409) return true;
  if (status !== 400 || data == null || typeof data !== "object") return false;
  const o = /** @type {Record<string, unknown>} */ (data);
  const nfe = o.non_field_errors;
  if (Array.isArray(nfe)) {
    const joined = nfe.map((x) => String(x).toLowerCase()).join(" ");
    if (joined.includes("unique")) return true;
  }
  const d = o.detail;
  if (typeof d === "string" && d.toLowerCase().includes("unique")) return true;
  return false;
}

/**
 * POST staff-memberships on the aggregator (company_id must be numeric). URL has no trailing slash.
 * @param {string | number} companyIdRaw
 * @param {{ userId: string }} ctx
 */
async function postStaffMembership(companyIdRaw, ctx) {
  const n = Number(companyIdRaw);
  if (!Number.isFinite(n)) {
    return {
      ok: false,
      status: 400,
      data: { detail: "company_id must be a finite number" },
      text: "",
    };
  }
  const url = AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, "");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Employer-Key": AGGREGATOR_KEY || "",
    },
    body: JSON.stringify(buildStaffMembershipBody(n, ctx)),
  });
  const text = await res.text();
  const data = parseUpstreamJson(text);
  const ok = res.ok || isDuplicateStaffMembershipResponse(res.status, data);
  return { ok, status: res.status, data, text };
}

async function handleStaffMembershipsCreate(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const raw =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? /** @type {Record<string, unknown>} */ ({ ...req.body })
        : {};
    const n = Number(raw.company_id);
    if (!Number.isFinite(n)) {
      return res.status(400).json({
        detail: "company_id is required and must be a number",
      });
    }
    const payload = buildStaffMembershipBody(n, ctx, raw);
    const url = AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, "");
    const upstream = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
      body: JSON.stringify(payload),
    });
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (
      !upstream.ok &&
      !isDuplicateStaffMembershipResponse(upstream.status, data)
    ) {
      return res
        .status(upstream.status >= 400 ? upstream.status : 502)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Staff membership error" },
        );
    }
    const okStatus =
      upstream.status >= 200 && upstream.status < 300 ? upstream.status : 201;
    const responseBody = typeof data === "object" && data !== null ? data : {};
    if (payload.status === "pending") {
      const membershipId =
        responseBody &&
        typeof responseBody === "object" &&
        responseBody.id != null
          ? responseBody.id
          : null;
      if (membershipId != null) {
        void notifyCompanyAdminsPendingMember(n, ctx, membershipId);
      }
    }
    return res.status(okStatus).json(responseBody);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleStaffMembershipsList(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const url = new URL(AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, ""));
    for (const [k, v] of Object.entries(req.query || {})) {
      if (v === undefined || v === "") continue;
      const val = Array.isArray(v) ? v[0] : v;
      url.searchParams.set(k, String(val));
    }
    const ext = String(
      req.query.external_user_id || req.query.staff_user_id || "",
    ).trim();
    if (ext && ext !== ctx.userId) {
      return res.status(403).json({
        detail: "external_user_id does not match authenticated user",
      });
    }
    if (
      !url.searchParams.has("external_user_id") &&
      !url.searchParams.has("staff_user_id") &&
      ctx.userId
    ) {
      url.searchParams.set("external_user_id", String(ctx.userId));
    }
    const upstream = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (!upstream.ok) {
      return res
        .status(upstream.status >= 400 ? upstream.status : 502)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Staff memberships list error" },
        );
    }
    return res.status(200).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerCompanyStaffList(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const raw = String(req.params.companyId || "").trim();
    const pk = Number(raw);
    if (!Number.isFinite(pk) || pk <= 0 || !Number.isInteger(pk)) {
      return res.status(400).json({
        detail:
          "Employer company routes use numeric primary key in the path, not company name.",
      });
    }
    const url = new URL(AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, ""));
    url.searchParams.set("company_id", String(pk));
    const upstream = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (!upstream.ok) {
      return res
        .status(upstream.status >= 400 ? upstream.status : 502)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Staff memberships list error" },
        );
    }
    return res.status(200).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleStaffMembershipDelete(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const membershipId = String(req.params.membershipId || "").trim();
    if (!membershipId) {
      return res.status(400).json({ detail: "membership id is required" });
    }
    const url = new URL(
      `${AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, "")}/${encodeURIComponent(membershipId)}`,
    );
    url.searchParams.set("external_user_id", String(ctx.userId));
    const upstream = await fetch(url.toString(), {
      method: "DELETE",
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    if (upstream.status === 204) {
      return res.status(204).send();
    }
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (upstream.status === 403) {
      const errMsg =
        data &&
        typeof data === "object" &&
        data !== null &&
        typeof (/** @type {Record<string, unknown>} */ (data).error) ===
          "string"
          ? /** @type {Record<string, unknown>} */ (data).error
          : typeof (/** @type {Record<string, unknown>} */ (data).detail) ===
              "string"
            ? /** @type {Record<string, unknown>} */ (data).detail
            : "Not allowed";
      return res.status(403).json({ error: errMsg });
    }
    if (!upstream.ok) {
      return res
        .status(upstream.status >= 400 ? upstream.status : 502)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Staff membership delete error" },
        );
    }
    return res
      .status(upstream.status)
      .json(typeof data === "object" && data !== null ? data : {});
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleStaffMembershipPatch(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const membershipId = String(req.params.membershipId || "").trim();
    if (!membershipId) {
      return res.status(400).json({ detail: "membership id is required" });
    }
    const raw =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? /** @type {Record<string, unknown>} */ ({ ...req.body })
        : {};
    const patchBody = {};
    if (Object.prototype.hasOwnProperty.call(raw, "is_admin")) {
      patchBody.is_admin = Boolean(raw.is_admin);
    }
    if (Object.prototype.hasOwnProperty.call(raw, "status")) {
      const status = normalizeStaffMembershipStatus(raw.status);
      if (!status) {
        return res.status(400).json({
          detail: "status must be pending, member, or admin.",
        });
      }
      patchBody.status = status;
      if (status === "admin") patchBody.is_admin = true;
      if (status === "member") patchBody.is_admin = false;
      if (status === "pending") patchBody.is_admin = false;
    }
    if (Object.keys(patchBody).length === 0) {
      return res
        .status(400)
        .json({ detail: "Provide is_admin and/or status in body." });
    }
    const url = new URL(
      `${AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, "")}/${encodeURIComponent(membershipId)}`,
    );
    url.searchParams.set("external_user_id", String(ctx.userId));
    const upstream = await fetch(url.toString(), {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
      body: JSON.stringify(patchBody),
    });
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (!upstream.ok) {
      return res
        .status(upstream.status >= 400 ? upstream.status : 502)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Staff membership update error" },
        );
    }
    return res
      .status(
        upstream.status >= 200 && upstream.status < 300 ? upstream.status : 200,
      )
      .json(typeof data === "object" && data !== null ? data : {});
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerCompaniesForUser(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const root = AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, "");
    let listUrl;
    if (COMPANIES_API_LEGACY) {
      listUrl = new URL(root);
      listUrl.searchParams.set("staff_user_id", ctx.userId);
    } else {
      listUrl = new URL(`${root}/for-user`);
      listUrl.searchParams.set("external_user_id", ctx.userId);
    }
    const upstream = await fetch(listUrl.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      return res
        .status(502)
        .json({ detail: "Invalid response from job aggregator" });
    }
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator companies (for-user) error" },
        );
    }
    return res.status(200).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerCompanyDetailRead(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const raw = String(req.params.companyId || "").trim();
    if (!raw || raw === "for-user") {
      return res
        .status(400)
        .json({ detail: "company id is required in the URL path" });
    }
    const pk = Number(raw);
    if (!Number.isFinite(pk) || pk <= 0 || !Number.isInteger(pk)) {
      return res.status(400).json({
        detail:
          "Employer company routes use numeric primary key in the path, not company name.",
      });
    }
    const root = AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, "");
    const u = new URL(`${root}/${pk}`);
    if (!COMPANIES_API_LEGACY) {
      u.searchParams.set("external_user_id", ctx.userId);
    }
    for (const [k, v] of Object.entries(req.query)) {
      if (v === undefined || v === "") continue;
      if (k === "external_user_id" || k === "staff_user_id") continue;
      const val = Array.isArray(v) ? v[0] : v;
      u.searchParams.set(k, String(val));
    }
    const upstream = await fetch(u.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      return res
        .status(502)
        .json({ detail: "Invalid response from job aggregator" });
    }
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator company detail read error" },
        );
    }
    return res.status(200).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerCompanyMembers(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const raw = String(req.params.companyId || "").trim();
    if (!raw) {
      return res
        .status(400)
        .json({ detail: "company id is required in the URL path" });
    }
    const pk = Number(raw);
    if (!Number.isFinite(pk) || pk <= 0 || !Number.isInteger(pk)) {
      return res.status(400).json({
        detail:
          "Employer company routes use numeric primary key in the path, not company name.",
      });
    }
    const link = await postStaffMembership(pk, ctx);
    if (!link.ok) {
      return res
        .status(link.status >= 400 ? link.status : 502)
        .json(
          typeof link.data === "object" && link.data !== null
            ? link.data
            : { detail: link.text || "Could not create staff membership" },
        );
    }
    const okStatus =
      link.status >= 200 && link.status < 300 ? link.status : 201;
    return res
      .status(okStatus)
      .json(
        typeof link.data === "object" && link.data !== null ? link.data : {},
      );
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerCompaniesList(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    if (COMPANIES_API_LEGACY) {
      /** Upstream contract: GET …/api/employer/companies?search=… (e.g. Railway). */
      const pickerList = String(req.query.picker || "").trim() === "1";
      const searchForUpstream = String(
        req.query.search || req.query.name || req.query.q || "",
      ).trim();
      const requested = String(req.query.staff_user_id || "").trim();
      /** Upstream list URL must be …/companies?search=… not …/companies/?… (404 on Railway). */
      const listUrl = new URL(AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, ""));
      if (pickerList) {
        for (const key of [
          "page",
          "page_size",
          "limit",
          "ordering",
          "search",
        ]) {
          const v = req.query[key];
          if (v === undefined || v === "") continue;
          const val = Array.isArray(v) ? v[0] : v;
          listUrl.searchParams.set(key, String(val));
        }
        if (
          !listUrl.searchParams.has("page_size") &&
          !listUrl.searchParams.has("limit")
        ) {
          listUrl.searchParams.set("page_size", "200");
        }
      } else if (searchForUpstream) {
        listUrl.searchParams.set("search", searchForUpstream);
        for (const key of ["page", "limit", "page_size", "ordering"]) {
          const v = req.query[key];
          if (v === undefined || v === "") continue;
          const val = Array.isArray(v) ? v[0] : v;
          listUrl.searchParams.set(key, String(val));
        }
      } else {
        if (!requested) {
          return res.status(400).json({
            detail:
              "staff_user_id query parameter is required (or pass search= or picker=1 for company list)",
          });
        }
        if (requested !== ctx.userId) {
          return res.status(403).json({
            detail: "staff_user_id does not match authenticated user",
          });
        }
        listUrl.searchParams.set("staff_user_id", ctx.userId);
      }
      const upstream = await fetch(listUrl.toString(), {
        headers: {
          Accept: "application/json",
          "X-Employer-Key": AGGREGATOR_KEY,
        },
      });
      const text = await upstream.text();
      let data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        return res
          .status(502)
          .json({ detail: "Invalid response from job aggregator" });
      }
      if (!upstream.ok) {
        return res
          .status(upstream.status)
          .json(
            typeof data === "object" && data !== null
              ? data
              : { detail: text || "Aggregator companies error" },
          );
      }
      return res.status(200).json(data);
    }

    const ext = String(
      req.query.external_user_id || req.query.staff_user_id || "",
    ).trim();
    if (ext && ext !== ctx.userId) {
      return res.status(403).json({
        detail: "external_user_id does not match authenticated user",
      });
    }
    const listUrl2 = new URL(AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, ""));
    const pickerListNew = String(req.query.picker || "").trim() === "1";
    for (const [k, v] of Object.entries(req.query)) {
      if (v === undefined || v === "") continue;
      if (k === "picker") continue;
      const val = Array.isArray(v) ? v[0] : v;
      listUrl2.searchParams.set(k, String(val));
    }
    if (
      pickerListNew &&
      !listUrl2.searchParams.has("page_size") &&
      !listUrl2.searchParams.has("limit")
    ) {
      listUrl2.searchParams.set("page_size", "200");
    }
    const upstream = await fetch(listUrl2.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      return res
        .status(502)
        .json({ detail: "Invalid response from job aggregator" });
    }
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator companies error" },
        );
    }
    return res.status(200).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerCompaniesCreate(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const rawBody = EMBED_STAFF_USER_IDS_IN_COMPANY_BODY
      ? prepareEmployerCompanyPayloadLegacy(req, ctx)
      : prepareEmployerCompanyPayloadNew(req);
    const postUrl = AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, "");
    const upstream = await fetch(postUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
      body: JSON.stringify(rawBody),
    });
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator company create error" },
        );
    }
    if (!EMBED_STAFF_USER_IDS_IN_COMPANY_BODY) {
      const newId = extractCompanyIdFromUpstreamCreate(data);
      const num = Number(newId);
      if (newId !== "" && Number.isFinite(num)) {
        const link = await postStaffMembership(num, ctx);
        if (!link.ok) {
          return res.status(502).json({
            detail:
              "Company was created but staff membership failed. Retry from your profile or contact support.",
            company: data,
            membership_error:
              typeof link.data === "object" && link.data !== null
                ? link.data
                : link.text,
          });
        }
      }
    }
    return res.status(upstream.status).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

/**
 * Aggregator company detail write (PATCH/POST/PUT).
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 */
async function handleEmployerCompanyDetailWrite(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const raw = String(req.params.companyId || "").trim();
    if (!raw) {
      return res
        .status(400)
        .json({ detail: "company id is required in the URL path" });
    }
    const pk = Number(raw);
    if (!Number.isFinite(pk) || pk <= 0 || !Number.isInteger(pk)) {
      return res.status(400).json({
        detail:
          "Employer company routes use numeric primary key in the path, not company name.",
      });
    }
    const method = String(req.method || "PATCH").toUpperCase();
    if (!["PATCH", "POST", "PUT"].includes(method)) {
      return res.status(405).json({ detail: "Method not allowed" });
    }
    const root = AGGREGATOR_COMPANIES_ROOT.replace(/\/$/, "");
    const u = new URL(`${root}/${pk}`);
    if (!COMPANIES_API_LEGACY) {
      u.searchParams.set("external_user_id", ctx.userId);
    }
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    const isMultipart = contentType.includes("multipart/form-data");
    if (isMultipart) {
      let buffer;
      try {
        buffer = await readRequestBodyIntoBuffer(req);
      } catch (e) {
        const code = /** @type {Error & { code?: string }} */ (e).code;
        const detail =
          code === "PAYLOAD_TOO_LARGE"
            ? `Upload exceeds ${MULTIPART_BODY_MAX_BYTES / (1024 * 1024)}MB limit.`
            : "Could not read multipart upload.";
        console.error("[employer-jobs-proxy] multipart read failed:", e);
        return res.status(400).json({ detail });
      }
      if (!buffer.length) {
        return res.status(400).json({ detail: "Empty multipart body" });
      }
      const upstream = await fetch(u.toString(), {
        method,
        headers: {
          "Content-Type": String(req.headers["content-type"] || ""),
          "X-Employer-Key": AGGREGATOR_KEY,
          Accept: "application/json",
        },
        body: buffer,
      });
      const text = await upstream.text();
      const data = parseUpstreamJson(text);
      if (!upstream.ok) {
        return res
          .status(upstream.status)
          .json(
            typeof data === "object" && data !== null
              ? data
              : { detail: text || "Aggregator company detail error" },
          );
      }
      return res.status(upstream.status).json(data);
    }
    const rawBody = EMBED_STAFF_USER_IDS_IN_COMPANY_BODY
      ? prepareEmployerCompanyPayloadLegacy(req, ctx)
      : prepareEmployerCompanyPayloadNew(req);
    const upstream = await fetch(u.toString(), {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
      body: JSON.stringify(rawBody),
    });
    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator company detail error" },
        );
    }
    return res.status(upstream.status).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerJobsList(req, res) {
  try {
    const ctx = await requireEmployerCompany(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }

    // Upstream: same as `https://…railway.app/api/employer/jobs?company_id=<linked id>`.
    const listUrl = new URL(AGGREGATOR_EMPLOYER_JOBS_URL);
    const requestedCompanyId = String(req.query.company_id || "").trim();
    const requestedCompany = String(req.query.company || "").trim();
    const ctxId = ctx.companyId ? String(ctx.companyId).trim() : "";
    if (ctxId) {
      listUrl.searchParams.set("company_id", ctxId);
    } else if (requestedCompanyId) {
      listUrl.searchParams.set("company_id", requestedCompanyId);
    } else if (requestedCompany) {
      listUrl.searchParams.set("company", requestedCompany);
    } else if (ctx.company) {
      listUrl.searchParams.set("company", ctx.company);
    }

    for (const key of ["page", "page_size", "limit", "ordering"]) {
      const v = req.query[key];
      if (v === undefined || v === "") continue;
      const val = Array.isArray(v) ? v[0] : v;
      listUrl.searchParams.set(key, String(val));
    }
    if (
      !listUrl.searchParams.has("page_size") &&
      !listUrl.searchParams.has("limit")
    ) {
      listUrl.searchParams.set("page_size", "200");
    }

    const upstream = await fetch(listUrl.toString(), {
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });

    const text = await upstream.text();
    const parsed = parseAggregatorJsonResponse(
      text,
      upstream.status,
      upstream.ok,
    );
    if (!parsed.ok) {
      return res.status(parsed.status).json({ detail: parsed.detail });
    }
    const data = parsed.data;

    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator list error" },
        );
    }

    const results = Array.isArray(data)
      ? data
      : Array.isArray(data.results)
        ? data.results
        : Array.isArray(data.jobs)
          ? data.jobs
          : [];
    const mapped = results.map((row) => ({
      ...row,
      source: "aggregator",
    }));

    return res
      .status(200)
      .json({ results: mapped, pagination: data.pagination });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

app.get("/api/industries", handleIndustriesList);
app.get("/api/industries/", handleIndustriesList);
app.get("/api/employer/staff-memberships", handleStaffMembershipsList);
app.get("/api/employer/staff-memberships/", handleStaffMembershipsList);
app.post("/api/employer/staff-memberships", handleStaffMembershipsCreate);
app.post("/api/employer/staff-memberships/", handleStaffMembershipsCreate);
app.patch(
  "/api/employer/staff-memberships/:membershipId",
  handleStaffMembershipPatch,
);
app.patch(
  "/api/employer/staff-memberships/:membershipId/",
  handleStaffMembershipPatch,
);
app.delete(
  "/api/employer/staff-memberships/:membershipId",
  handleStaffMembershipDelete,
);
app.delete(
  "/api/employer/staff-memberships/:membershipId/",
  handleStaffMembershipDelete,
);
app.get(
  "/api/employer/companies/:companyId/staff",
  handleEmployerCompanyStaffList,
);
app.get(
  "/api/employer/companies/:companyId/staff/",
  handleEmployerCompanyStaffList,
);
app.get("/api/employer/companies/for-user", handleEmployerCompaniesForUser);
app.get("/api/employer/companies/for-user/", handleEmployerCompaniesForUser);
app.post(
  "/api/employer/companies/:companyId/members",
  handleEmployerCompanyMembers,
);
app.post(
  "/api/employer/companies/:companyId/members/",
  handleEmployerCompanyMembers,
);
app.get("/api/employer/companies/:companyId", handleEmployerCompanyDetailRead);
app.get("/api/employer/companies/:companyId/", handleEmployerCompanyDetailRead);
app.patch(
  "/api/employer/companies/:companyId",
  handleEmployerCompanyDetailWrite,
);
app.patch(
  "/api/employer/companies/:companyId/",
  handleEmployerCompanyDetailWrite,
);
app.post(
  "/api/employer/companies/:companyId",
  handleEmployerCompanyDetailWrite,
);
app.post(
  "/api/employer/companies/:companyId/",
  handleEmployerCompanyDetailWrite,
);
app.put("/api/employer/companies/:companyId", handleEmployerCompanyDetailWrite);
app.put(
  "/api/employer/companies/:companyId/",
  handleEmployerCompanyDetailWrite,
);
app.get("/api/employer/companies", handleEmployerCompaniesList);
app.get("/api/employer/companies/", handleEmployerCompaniesList);
app.post("/api/employer/companies", handleEmployerCompaniesCreate);
app.post("/api/employer/companies/", handleEmployerCompaniesCreate);

app.get("/api/employer/jobs", handleEmployerJobsList);
app.get("/api/employer/jobs/", handleEmployerJobsList);

/**
 * @param {Record<string, unknown>} body
 * @param {Record<string, unknown>} [payload]
 */
function collectJobSkillNamesForCatalog(body, payload = {}) {
  const names = [];
  if (hasBodyRequiredSkills(body)) {
    names.push(
      ...normalizeBodyStringArrayInput(getBodyRequiredSkills(body), 12),
    );
  }
  if (hasBodyPreferredSkills(body)) {
    names.push(
      ...normalizeBodyStringArrayInput(getBodyPreferredSkills(body), 8),
    );
  }
  const req = payload[AGG_FIELD_SKILLS_REQUIRED];
  if (Array.isArray(req)) {
    names.push(...req.map((x) => String(x ?? "").trim()).filter(Boolean));
  }
  const pref = payload[AGG_FIELD_SKILLS_PREFERRED];
  if (Array.isArray(pref)) {
    names.push(...pref.map((x) => String(x ?? "").trim()).filter(Boolean));
  }
  return dedupeSkillNames(names);
}

async function handleEmployerJobPreviewParse(req, res) {
  try {
    const ctx = await requireEmployerCompany(req, res);
    if (!ctx) return;

    const fullDescription = String(req.body?.full_description ?? "").trim();
    if (!fullDescription) {
      return res.status(400).json({ detail: "full_description is required" });
    }

    const gemini = await extractJobSectionsFromDescription(fullDescription);
    if (!gemini.ok) {
      const { extractSkillsFromTextFallback } =
        await import("./jobSkillsFallback.mjs");
      const fallbackSkills = extractSkillsFromTextFallback(fullDescription);
      scheduleSkillsCatalogSync({
        mainApiBase: MAIN_API_BASE,
        authHeader: req.headers.authorization,
        skillNames: fallbackSkills,
        context: "preview-parse-fallback",
      });
      return res.status(200).json({
        description: "",
        responsibilities: [],
        qualifications: [],
        skills: fallbackSkills,
        skills_preferred: [],
        useDescriptionOnly: true,
        aiAvailable: false,
      });
    }

    const requiredSkills = gemini.skills ?? [];
    const preferredSkills = gemini.skills_preferred ?? [];
    scheduleSkillsCatalogSync({
      mainApiBase: MAIN_API_BASE,
      authHeader: req.headers.authorization,
      skillNames: [...requiredSkills, ...preferredSkills],
      context: "preview-parse",
    });

    return res.status(200).json({
      description: gemini.description,
      responsibilities: gemini.responsibilities,
      qualifications: gemini.qualifications,
      skills: requiredSkills,
      skills_preferred: preferredSkills,
      useDescriptionOnly: gemini.useDescriptionOnly,
      aiAvailable: true,
    });
  } catch (e) {
    console.error("[employer-jobs-proxy] preview-parse:", e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

app.post("/api/employer/jobs/preview-parse", handleEmployerJobPreviewParse);
app.post("/api/employer/jobs/preview-parse/", handleEmployerJobPreviewParse);

/** Register detail mutations before collection POST so `POST /api/employer/jobs` never shadows `/:jobId`. */
app.patch("/api/employer/jobs/:jobId", handleEmployerJobUpdate);
app.patch("/api/employer/jobs/:jobId/", handleEmployerJobUpdate);
app.post("/api/employer/jobs/:jobId", handleEmployerJobUpdate);
app.post("/api/employer/jobs/:jobId/", handleEmployerJobUpdate);
app.delete("/api/employer/jobs/:jobId", handleEmployerJobDelete);
app.delete("/api/employer/jobs/:jobId/", handleEmployerJobDelete);

async function handleEmployerJobDetail(req, res) {
  try {
    const ctx = await requireEmployerCompany(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const { jobId } = req.params;
    const url = jobDetailUpstreamUrl(jobId, req, ctx);
    const upstream = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    const parsed = parseAggregatorJsonResponse(
      text,
      upstream.status,
      upstream.ok,
    );
    if (!parsed.ok) {
      return res.status(parsed.status).json({ detail: parsed.detail });
    }
    const data = parsed.data;
    if (!upstream.ok) {
      if (String(process.env.EMPLOYER_PROXY_DEBUG || "").trim() === "1") {
        console.warn(
          "[employer-jobs-proxy] upstream GET job:",
          upstream.status,
          url,
        );
      }
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator job detail error" },
        );
    }
    const enriched =
      typeof data === "object" && data !== null && !Array.isArray(data)
        ? { ...data, source: "aggregator" }
        : data;
    return res.status(upstream.status).json(enriched);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

app.get("/api/employer/jobs/:jobId", handleEmployerJobDetail);
app.get("/api/employer/jobs/:jobId/", handleEmployerJobDetail);

/**
 * GET /api/employer/jobs/:jobId/applicants — recruiter view (BFF adds X-Employer-Key).
 * Upstream: GET {AGGREGATOR}/api/jobs/{job_id}/applicants
 */
async function handleEmployerJobApplicants(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }
    const { jobId } = req.params;
    const id = encodeURIComponent(String(jobId || "").trim());
    const upstreamUrl = new URL(
      `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}/api/jobs/${id}/applicants`,
    );
    for (const [key, val] of Object.entries(req.query || {})) {
      if (val == null || val === "") continue;
      if (Array.isArray(val)) {
        val.forEach((v) => upstreamUrl.searchParams.append(key, String(v)));
      } else {
        upstreamUrl.searchParams.set(key, String(val));
      }
    }
    if (!upstreamUrl.searchParams.has("external_user_id") && ctx.userId) {
      upstreamUrl.searchParams.set("external_user_id", ctx.userId);
    }
    const upstream = await fetch(upstreamUrl.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    const parsed = parseAggregatorJsonResponse(
      text,
      upstream.status,
      upstream.ok,
    );
    if (!parsed.ok) {
      return res.status(parsed.status).json({ detail: parsed.detail });
    }
    return res.status(upstream.status).json(parsed.data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

app.get("/api/employer/jobs/:jobId/applicants", handleEmployerJobApplicants);
app.get("/api/employer/jobs/:jobId/applicants/", handleEmployerJobApplicants);

/** GET /api/app/users/me/applications */
async function handleAppMyApplications(req, res) {
  try {
    await forwardAppJobApplication(req, res, {
      method: "GET",
      upstreamPath: "/api/users/me/applications",
      queryMode: "applications",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.get("/api/app/users/me/applications", handleAppMyApplications);
app.get("/api/app/users/me/applications/", handleAppMyApplications);

/** POST /api/app/jobs/:jobId/apply */
async function handleAppJobApply(req, res) {
  try {
    const id = encodeURIComponent(String(req.params.jobId || "").trim());
    await forwardAppJobApplication(req, res, {
      method: "POST",
      upstreamPath: `/api/jobs/${id}/apply`,
      queryMode: "none",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.post("/api/app/jobs/:jobId/apply", handleAppJobApply);
app.post("/api/app/jobs/:jobId/apply/", handleAppJobApply);

/** DELETE /api/app/jobs/:jobId/application */
async function handleAppJobWithdrawApplication(req, res) {
  try {
    const id = encodeURIComponent(String(req.params.jobId || "").trim());
    await forwardAppJobApplication(req, res, {
      method: "DELETE",
      upstreamPath: `/api/jobs/${id}/application`,
      queryMode: "withdraw",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.delete("/api/app/jobs/:jobId/application", handleAppJobWithdrawApplication);
app.delete(
  "/api/app/jobs/:jobId/application/",
  handleAppJobWithdrawApplication,
);

/** POST|DELETE /api/app/jobs/:jobId/save */
async function handleAppJobSave(req, res) {
  try {
    const id = encodeURIComponent(String(req.params.jobId || "").trim());
    await forwardAppJobApplication(req, res, {
      method: req.method,
      upstreamPath: `/api/jobs/${id}/save`,
      queryMode: "none",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.post("/api/app/jobs/:jobId/save", handleAppJobSave);
app.post("/api/app/jobs/:jobId/save/", handleAppJobSave);
app.delete("/api/app/jobs/:jobId/save", handleAppJobSave);
app.delete("/api/app/jobs/:jobId/save/", handleAppJobSave);

/** POST /api/app/jobs/:jobId/application/confirm-external */
async function handleAppConfirmExternalApplication(req, res) {
  try {
    const id = encodeURIComponent(String(req.params.jobId || "").trim());
    await forwardAppJobApplication(req, res, {
      method: "POST",
      upstreamPath: `/api/jobs/${id}/application/confirm-external`,
      queryMode: "none",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.post(
  "/api/app/jobs/:jobId/application/confirm-external",
  handleAppConfirmExternalApplication,
);
app.post(
  "/api/app/jobs/:jobId/application/confirm-external/",
  handleAppConfirmExternalApplication,
);

/** PATCH /api/app/jobs/:jobId/application/status */
async function handleAppUpdateApplicationStatus(req, res) {
  try {
    const id = encodeURIComponent(String(req.params.jobId || "").trim());
    await forwardAppJobApplication(req, res, {
      method: "PATCH",
      upstreamPath: `/api/jobs/${id}/application/status`,
      queryMode: "none",
      bodyMode: "status",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.patch(
  "/api/app/jobs/:jobId/application/status",
  handleAppUpdateApplicationStatus,
);
app.patch(
  "/api/app/jobs/:jobId/application/status/",
  handleAppUpdateApplicationStatus,
);

/**
 * GET /api/app/jobs/:jobId/applicants — recruiter view (X-Employer-Key).
 * Upstream: GET {AGGREGATOR}/api/jobs/{job_id}/applicants
 */
async function handleAppJobApplicants(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        success: false,
        message:
          "EMPLOYER_POST_SECRET is not set. Add it to .env and restart the BFF.",
        data: null,
        error: "server_config",
      });
    }
    const { jobId } = req.params;
    const id = encodeURIComponent(String(jobId || "").trim());
    const upstreamUrl = new URL(
      `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}/api/jobs/${id}/applicants`,
    );
    for (const [key, val] of Object.entries(req.query || {})) {
      if (val == null || val === "") continue;
      if (Array.isArray(val)) {
        val.forEach((v) => upstreamUrl.searchParams.append(key, String(v)));
      } else {
        upstreamUrl.searchParams.set(key, String(val));
      }
    }
    if (!upstreamUrl.searchParams.has("external_user_id") && ctx.userId) {
      upstreamUrl.searchParams.set("external_user_id", ctx.userId);
    }
    const upstream = await fetch(upstreamUrl.toString(), {
      headers: {
        Accept: "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    const normalized = normalizeAppBffJson(text, upstream.status, upstream.ok);
    return res.status(normalized.httpStatus).json({
      success: normalized.success,
      message: normalized.message,
      data: normalized.data,
      ...(normalized.error ? { error: normalized.error } : {}),
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.get("/api/app/jobs/:jobId/applicants", handleAppJobApplicants);
app.get("/api/app/jobs/:jobId/applicants/", handleAppJobApplicants);

/**
 * Employer JWT → aggregator with X-Employer-Key (app BFF envelope).
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {{ method: string; upstreamPath: string }} opts
 */
async function forwardAppEmployerAggregator(req, res, opts) {
  const ctx = await requireEmployerAuth(req, res);
  if (!ctx) return;
  if (!AGGREGATOR_KEY) {
    return res.status(500).json({
      success: false,
      message:
        "EMPLOYER_POST_SECRET is not set. Add it to .env and restart the BFF.",
      data: null,
      error: "server_config",
    });
  }
  const upstreamUrl = new URL(
    `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}${opts.upstreamPath}`,
  );
  for (const [key, val] of Object.entries(req.query || {})) {
    if (val == null || val === "") continue;
    if (Array.isArray(val)) {
      val.forEach((v) => upstreamUrl.searchParams.append(key, String(v)));
    } else {
      upstreamUrl.searchParams.set(key, String(val));
    }
  }
  if (!upstreamUrl.searchParams.has("external_user_id") && ctx.userId) {
    upstreamUrl.searchParams.set("external_user_id", ctx.userId);
  }
  /** @type {RequestInit} */
  const fetchInit = {
    method: opts.method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Employer-Key": AGGREGATOR_KEY,
    },
  };
  if (["POST", "PATCH", "PUT"].includes(opts.method) && req.body != null) {
    fetchInit.body = JSON.stringify(req.body);
  }
  const upstream = await fetch(upstreamUrl.toString(), fetchInit);
  const text = await upstream.text();
  const normalized = normalizeAppBffJson(text, upstream.status, upstream.ok);
  return res.status(normalized.httpStatus).json({
    success: normalized.success,
    message: normalized.message,
    data: normalized.data,
    ...(normalized.error ? { error: normalized.error } : {}),
  });
}

/**
 * Job seeker JWT → aggregator CV-view routes (X-Application-Key).
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {{ method: string; upstreamPath: string }} opts
 */
async function forwardAppApplicantCvViews(req, res, opts) {
  const ctx = await requireUserAuth(req, res);
  if (!ctx) return;
  if (!AGGREGATOR_APPLICATION_KEY) {
    return res.status(500).json({
      success: false,
      message:
        "JOB_AGGREGATOR_APPLICATION_KEY is not set. Configure it server-side and restart the BFF.",
      data: null,
      error: "server_config",
    });
  }
  const upstreamUrl = new URL(
    `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}${opts.upstreamPath}`,
  );
  upstreamUrl.searchParams.set("external_user_id", ctx.userId);
  for (const [key, val] of Object.entries(req.query || {})) {
    if (val == null || val === "" || key === "external_user_id") continue;
    if (Array.isArray(val)) {
      val.forEach((v) => upstreamUrl.searchParams.append(key, String(v)));
    } else {
      upstreamUrl.searchParams.set(key, String(val));
    }
  }
  /** @type {RequestInit} */
  const fetchInit = {
    method: opts.method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Application-Key": AGGREGATOR_APPLICATION_KEY,
      "X-Breneo-User-Id": String(ctx.userId),
    },
  };
  if (["POST", "PATCH", "PUT"].includes(opts.method) && req.body != null) {
    fetchInit.body = JSON.stringify(req.body);
  }
  const upstream = await fetch(upstreamUrl.toString(), fetchInit);
  const text = await upstream.text();
  const normalized = normalizeAppBffJson(text, upstream.status, upstream.ok);
  return res.status(normalized.httpStatus).json({
    success: normalized.success,
    message: normalized.message,
    data: normalized.data,
    ...(normalized.error ? { error: normalized.error } : {}),
  });
}

/** POST /api/app/jobs/:jobId/applicants/:applicantUserId/cv-view */
async function handleAppRecordApplicantCvView(req, res) {
  try {
    const ctx = await requireEmployerAuth(req, res);
    if (!ctx) return;
    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        success: false,
        message:
          "EMPLOYER_POST_SECRET is not set. Add it to .env and restart the BFF.",
        data: null,
        error: "server_config",
      });
    }

    const jobId = String(req.params.jobId || "").trim();
    const applicantUserId = String(req.params.applicantUserId || "").trim();
    if (!jobId || !applicantUserId) {
      return res.status(400).json({
        success: false,
        message: "job id and applicant user id are required",
        data: null,
        error: "invalid_request",
      });
    }

    const upstreamUrl = new URL(
      `${AGGREGATOR_BASE_URL.replace(/\/$/, "")}/api/jobs/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(applicantUserId)}/cv-view`,
    );
    if (!upstreamUrl.searchParams.has("external_user_id") && ctx.userId) {
      upstreamUrl.searchParams.set("external_user_id", ctx.userId);
    }

    const upstream = await fetch(upstreamUrl.toString(), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    const normalized = normalizeAppBffJson(text, upstream.status, upstream.ok);

    if (normalized.success && isFcmConfigured()) {
      const data =
        normalized.data && typeof normalized.data === "object"
          ? /** @type {Record<string, unknown>} */ (normalized.data)
          : {};
      const jobTitle =
        typeof data.job_title === "string" && data.job_title.trim()
          ? data.job_title.trim()
          : "your application";
      const companyName =
        typeof data.company_name === "string" && data.company_name.trim()
          ? data.company_name.trim()
          : "An employer";
      const viewCount =
        typeof data.view_count === "number" ? data.view_count : undefined;
      const viewSuffix =
        viewCount != null && viewCount > 1 ? ` (${viewCount} views)` : "";
      const cvViewId = data.id != null ? String(data.id) : `${jobId}:${applicantUserId}`;

      sendFcmToUser({
        recipientId: applicantUserId,
        title: "Employer viewed your CV",
        message: `${companyName} — ${jobTitle}${viewSuffix}`,
        tag: `cv_view:${cvViewId}`,
        url: "/notifications?tab=cv_views",
      }).catch((e) => {
        console.warn("[fcm] CV view push failed:", e);
      });
    }

    return res.status(normalized.httpStatus).json({
      success: normalized.success,
      message: normalized.message,
      data: normalized.data,
      ...(normalized.error ? { error: normalized.error } : {}),
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

app.post(
  "/api/app/jobs/:jobId/applicants/:applicantUserId/cv-view",
  handleAppRecordApplicantCvView,
);
app.post(
  "/api/app/jobs/:jobId/applicants/:applicantUserId/cv-view/",
  handleAppRecordApplicantCvView,
);

/** GET /api/app/users/me/cv-views */
async function handleAppMyCvViews(req, res) {
  try {
    await forwardAppApplicantCvViews(req, res, {
      method: "GET",
      upstreamPath: "/api/users/me/cv-views",
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

/** PATCH /api/app/users/me/cv-views/:cvViewId */
async function handleAppAcknowledgeCvView(req, res) {
  try {
    const cvViewId = encodeURIComponent(
      String(req.params.cvViewId || "").trim(),
    );
    await forwardAppApplicantCvViews(req, res, {
      method: "PATCH",
      upstreamPath: `/api/users/me/cv-views/${cvViewId}`,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      error: "server_error",
    });
  }
}

registerFcmRoutes(app, { requireUserAuth });
registerExternalJobApplicationRoutes(app, { requireUserAuth });

app.get("/api/app/users/me/cv-views", handleAppMyCvViews);
app.get("/api/app/users/me/cv-views/", handleAppMyCvViews);
app.patch("/api/app/users/me/cv-views/:cvViewId", handleAppAcknowledgeCvView);
app.patch("/api/app/users/me/cv-views/:cvViewId/", handleAppAcknowledgeCvView);

function parseUpstreamJson(text) {
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

/**
 * Raw description text for Gemini = user field only (not employment_type_note appended later).
 * @param {Record<string, unknown>} body
 */
function getRawJobDescriptionForParsing(body) {
  return String(body?.full_description ?? "").trim();
}

/**
 * Gemini-only fields: description (2–3 sentence summary), Responsibilities[], qualifications[].
 * full_description on payload stays the employer’s full posting. If GEMINI_API_KEY is missing
 * or extraction fails: create omits these keys; patch clears arrays and description.
 *
 * @param {Record<string, unknown>} payload
 * @param {string} rawDescription
 */
async function attachParsedJobSectionsForCreate(payload, rawDescription) {
  const gemini = await extractJobSectionsFromDescription(rawDescription);
  if (!gemini.ok) return;
  if (gemini.description) {
    payload.description = gemini.description;
  }
  payload[AGG_FIELD_RESPONSIBILITIES] = gemini.responsibilities;
  payload[AGG_FIELD_QUALIFICATIONS] = gemini.qualifications;
  const existingSkills = payload[AGG_FIELD_SKILLS_REQUIRED];
  if (
    gemini.skills?.length &&
    (!Array.isArray(existingSkills) || existingSkills.length === 0)
  ) {
    setAggregatorSkillsRequired(payload, gemini.skills);
  }
  const existingPreferred = payload[AGG_FIELD_SKILLS_PREFERRED];
  if (
    gemini.skills_preferred?.length &&
    (!Array.isArray(existingPreferred) || existingPreferred.length === 0)
  ) {
    setAggregatorSkillsPreferred(payload, gemini.skills_preferred);
  }
}

/**
 * Apply employer preview / publish payload that already ran Gemini on the client path.
 * @param {Record<string, unknown>} payload
 * @param {Record<string, unknown>} body
 */
function applyClientParsedSections(payload, body) {
  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    payload.description = String(body.description ?? "").trim();
  }
  if (hasBodyResponsibilities(body)) {
    payload[AGG_FIELD_RESPONSIBILITIES] = normalizeBodyStringArrayInput(
      getBodyResponsibilities(body),
      6,
    );
  }
  if (hasBodyQualifications(body)) {
    payload[AGG_FIELD_QUALIFICATIONS] = normalizeBodyStringArrayInput(
      getBodyQualifications(body),
      6,
    );
  }
  const resolved = resolveJobSectionsAfterAi({
    description:
      typeof payload.description === "string" ? payload.description : "",
    responsibilities: payload[AGG_FIELD_RESPONSIBILITIES] ?? [],
    qualifications: payload[AGG_FIELD_QUALIFICATIONS] ?? [],
  });
  payload.description = resolved.description;
  payload[AGG_FIELD_RESPONSIBILITIES] = resolved.responsibilities;
  payload[AGG_FIELD_QUALIFICATIONS] = resolved.qualifications;
  if (hasBodyRequiredSkills(body)) {
    setAggregatorSkillsRequired(
      payload,
      normalizeBodyStringArrayInput(getBodyRequiredSkills(body), 12),
    );
  }
  if (hasBodyPreferredSkills(body)) {
    setAggregatorSkillsPreferred(
      payload,
      normalizeBodyStringArrayInput(getBodyPreferredSkills(body), 8),
    );
  }
}

/**
 * @param {Record<string, unknown>} payload
 * @param {string} rawDescription
 */
async function attachParsedJobSectionsForPatchDescription(
  payload,
  rawDescription,
) {
  const gemini = await extractJobSectionsFromDescription(rawDescription);
  if (gemini.ok) {
    payload.description = gemini.description || "";
    payload[AGG_FIELD_RESPONSIBILITIES] = gemini.responsibilities;
    payload[AGG_FIELD_QUALIFICATIONS] = gemini.qualifications;
  } else {
    payload.description = "";
    payload[AGG_FIELD_RESPONSIBILITIES] = [];
    payload[AGG_FIELD_QUALIFICATIONS] = [];
  }
}

/**
 * Build payload for POST/PATCH from request body.
 * For PATCH, fields are optional and sent only when present.
 */
function buildAggregatorPayload(body, company, isPatch = false) {
  const payload = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body || {}, k);

  if (!isPatch || has("title")) {
    if (!body.title || !String(body.title).trim()) {
      return { ok: false, error: "title is required" };
    }
    payload.title = String(body.title).trim();
  }

  if (!isPatch || has("full_description")) {
    if (!body.full_description || !String(body.full_description).trim()) {
      return { ok: false, error: "full_description is required" };
    }
    let fullDesc = String(body.full_description).trim();
    if (body.employment_type_note && String(body.employment_type_note).trim()) {
      fullDesc += `\n\nEmployment: ${String(body.employment_type_note).trim()}`;
    }
    payload.full_description = fullDesc;
  }

  if (!isPatch || has("work_mode")) {
    payload.work_mode = normalizeWorkMode(body.work_mode);
  }

  if (!isPatch || has("employment_type_note")) {
    const employmentNote =
      body.employment_type_note != null
        ? String(body.employment_type_note).trim()
        : "";
    if (employmentNote) {
      payload.employment_type = employmentNote;
    }
  }

  // Aggregator POST expects company *name* in JSON; scope via ?company_id= on the URL.
  if (!isPatch) {
    const companyName = String(company || "").trim();
    if (!companyName) {
      return { ok: false, error: "company is required" };
    }
    payload.company = companyName;
  }

  if (has("location")) {
    if (body.location != null && String(body.location).trim() !== "") {
      payload.location = String(body.location).trim();
      if (!has("city")) payload.city = String(body.location).trim();
    } else if (isPatch) {
      payload.location = "";
      if (!has("city")) payload.city = "";
    }
  } else if (
    !isPatch &&
    body.location != null &&
    String(body.location).trim() !== ""
  ) {
    payload.location = String(body.location).trim();
    if (!has("city")) payload.city = String(body.location).trim();
  }

  if (has("location_country")) {
    if (
      body.location_country != null &&
      String(body.location_country).trim() !== ""
    ) {
      payload.location_country = String(body.location_country).trim();
      if (!has("country"))
        payload.country = String(body.location_country).trim();
    } else if (isPatch) {
      payload.location_country = "";
      if (!has("country")) payload.country = "";
    }
  } else if (
    !isPatch &&
    body.location_country != null &&
    String(body.location_country).trim() !== ""
  ) {
    payload.location_country = String(body.location_country).trim();
    if (!has("country")) payload.country = String(body.location_country).trim();
  }

  if (has("city")) {
    if (body.city != null && String(body.city).trim() !== "") {
      payload.city = String(body.city).trim();
      if (!has("location")) payload.location = String(body.city).trim();
    } else if (isPatch) {
      payload.city = "";
      if (!has("location")) payload.location = "";
    }
  } else if (!isPatch && body.city != null && String(body.city).trim() !== "") {
    payload.city = String(body.city).trim();
    if (!has("location")) payload.location = String(body.city).trim();
  }

  if (has("country")) {
    if (body.country != null && String(body.country).trim() !== "") {
      payload.country = String(body.country).trim();
      if (!has("location_country")) {
        payload.location_country = String(body.country).trim();
      }
    } else if (isPatch) {
      payload.country = "";
      if (!has("location_country")) payload.location_country = "";
    }
  } else if (
    !isPatch &&
    body.country != null &&
    String(body.country).trim() !== ""
  ) {
    payload.country = String(body.country).trim();
    if (!has("location_country")) {
      payload.location_country = String(body.country).trim();
    }
  }

  if (has("salary")) {
    if (body.salary != null && String(body.salary).trim() !== "") {
      payload.salary = String(body.salary).trim();
    } else if (isPatch) {
      payload.salary = "";
    }
  } else if (
    !isPatch &&
    body.salary != null &&
    String(body.salary).trim() !== ""
  ) {
    payload.salary = String(body.salary).trim();
  }

  if (!isPatch || has("apply_url")) {
    const applyResult = validateApplyUrl(body.apply_url);
    if (!applyResult.ok) return { ok: false, error: applyResult.error };
    if (applyResult.url) {
      payload.apply_url = applyResult.url;
    } else if (isPatch && has("apply_url")) {
      payload.apply_url = null;
    }
  }

  if (!isPatch || has("is_active")) {
    payload.is_active =
      typeof body.is_active === "boolean" ? body.is_active : true;
  }

  if (has("required_skills") || has("skills_required") || has("skills")) {
    setAggregatorSkillsRequired(
      payload,
      normalizeBodyStringArrayInput(getBodyRequiredSkills(body), 12),
    );
  }

  if (
    has("skills_preferred") ||
    has("skillsPreferred") ||
    has("preferred_skills")
  ) {
    setAggregatorSkillsPreferred(
      payload,
      normalizeBodyStringArrayInput(getBodyPreferredSkills(body), 8),
    );
  }

  if (isPatch) {
    if (hasBodyResponsibilities(body)) {
      payload[AGG_FIELD_RESPONSIBILITIES] = normalizeBodyStringArrayInput(
        getBodyResponsibilities(body),
        6,
      );
    }
    if (hasBodyQualifications(body)) {
      payload[AGG_FIELD_QUALIFICATIONS] = normalizeBodyStringArrayInput(
        getBodyQualifications(body),
        6,
      );
    }
    if (
      Object.prototype.hasOwnProperty.call(
        payload,
        AGG_FIELD_RESPONSIBILITIES,
      ) &&
      Object.prototype.hasOwnProperty.call(payload, AGG_FIELD_QUALIFICATIONS)
    ) {
      const resolved = resolveJobSectionsAfterAi({
        description:
          typeof payload.description === "string" ? payload.description : "",
        responsibilities: payload[AGG_FIELD_RESPONSIBILITIES],
        qualifications: payload[AGG_FIELD_QUALIFICATIONS],
      });
      payload[AGG_FIELD_RESPONSIBILITIES] = resolved.responsibilities;
      payload[AGG_FIELD_QUALIFICATIONS] = resolved.qualifications;
    }
  }

  return { ok: true, payload };
}

app.post("/api/employer/jobs", async (req, res) => {
  try {
    const ctx = await requireEmployerCompany(req, res);
    if (!ctx) return;
    const { company, companyId } = ctx;

    if (!AGGREGATOR_KEY) {
      console.error("JOB_AGGREGATOR_EMPLOYER_KEY is not set");
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }

    const built = buildAggregatorPayload(req.body, company, false);
    if (!built.ok) return res.status(400).json({ detail: built.error });
    const payload = built.payload;

    const bodyObj = /** @type {Record<string, unknown>} */ (req.body || {});
    const rawDesc = getRawJobDescriptionForParsing(bodyObj);
    const clientParsed = bodyObj.client_parsed_sections === true;
    try {
      if (clientParsed) {
        applyClientParsedSections(payload, bodyObj);
      } else {
        await attachParsedJobSectionsForCreate(payload, rawDesc);
      }
    } catch (e) {
      console.error(
        "[employer-jobs-proxy] unexpected job-section parser error (create):",
        e,
      );
    }

    scheduleSkillsCatalogSync({
      mainApiBase: MAIN_API_BASE,
      authHeader: req.headers.authorization,
      skillNames: collectJobSkillNamesForCatalog(bodyObj, payload),
      context: "job-create",
    });

    const upstream = await fetch(employerJobsCollectionUpstreamUrl(ctx, req), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
      body: JSON.stringify(payload),
    });

    const text = await upstream.text();
    const data = parseUpstreamJson(text);

    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator error" },
        );
    }

    const createdJobId = extractAggregatorJobId(data);
    const countryForPatch = String(
      payload.country || payload.location_country || "",
    ).trim();
    if (createdJobId && countryForPatch) {
      const aggregatorCompanyId = extractAggregatorCompanyIdFromJob(data);
      const patchCtx = aggregatorCompanyId
        ? { ...ctx, companyId: aggregatorCompanyId }
        : ctx;
      const patched = await patchAggregatorJobCountryAfterCreate(
        createdJobId,
        patchCtx,
        countryForPatch,
      );
      if (patched.ok && patched.data) {
        return res.status(upstream.status).json(patched.data);
      }
    }

    return res.status(upstream.status).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
});

async function handleEmployerJobUpdate(req, res) {
  try {
    const ctx = await requireEmployerCompany(req, res);
    if (!ctx) return;
    const { company } = ctx;
    const { jobId } = req.params;

    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }

    const built = buildAggregatorPayload(req.body, company, true);
    if (!built.ok) return res.status(400).json({ detail: built.error });
    const payload = built.payload;

    if (Object.keys(payload).length === 0) {
      return res.status(400).json({
        detail:
          "No fields to update. If you cleared optional fields, ensure the request still includes those keys (e.g. apply_url: null).",
      });
    }

    const bodyObj = /** @type {Record<string, unknown>} */ (req.body || {});
    const patchIncludesDescription = Object.prototype.hasOwnProperty.call(
      bodyObj,
      "full_description",
    );
    const patchIncludesClientStructured =
      hasBodyResponsibilities(bodyObj) || hasBodyQualifications(bodyObj);

    if (
      patchIncludesDescription &&
      !patchIncludesClientStructured &&
      bodyObj.client_parsed_sections !== true
    ) {
      const rawDesc = getRawJobDescriptionForParsing(bodyObj);
      if (rawDesc) {
        try {
          await attachParsedJobSectionsForPatchDescription(payload, rawDesc);
        } catch (e) {
          console.error(
            "[employer-jobs-proxy] unexpected job-section parser error (patch):",
            e,
          );
          payload.description = "";
          payload[AGG_FIELD_RESPONSIBILITIES] = [];
          payload[AGG_FIELD_QUALIFICATIONS] = [];
        }
      }
    } else if (bodyObj.client_parsed_sections === true) {
      applyClientParsedSections(payload, bodyObj);
    } else {
      applyClientRequiredSkills(payload, bodyObj);
    }

    if (String(process.env.EMPLOYER_PROXY_DEBUG || "").trim() === "1") {
      console.info("[employer-jobs-proxy] PATCH job payload skills:", {
        jobId,
        skills_required: payload[AGG_FIELD_SKILLS_REQUIRED],
        required_skills: payload.required_skills,
        client_parsed_sections: bodyObj.client_parsed_sections === true,
      });
    }

    const upstreamUrl = jobDetailUpstreamUrl(jobId, req, ctx);
    const upstream = await fetch(upstreamUrl, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Employer-Key": AGGREGATOR_KEY,
      },
      body: JSON.stringify(payload),
    });

    const text = await upstream.text();
    const data = parseUpstreamJson(text);
    if (!upstream.ok) {
      if (String(process.env.EMPLOYER_PROXY_DEBUG || "").trim() === "1") {
        console.warn(
          "[employer-jobs-proxy] upstream PATCH job:",
          upstream.status,
          upstreamUrl,
        );
      }
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator patch error" },
        );
    }
    return res.status(upstream.status).json(data);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

async function handleEmployerJobDelete(req, res) {
  try {
    const ctx = await requireEmployerCompany(req, res);
    if (!ctx) return;
    const { jobId } = req.params;

    if (!AGGREGATOR_KEY) {
      return res.status(500).json({
        detail:
          "JOB_AGGREGATOR_EMPLOYER_KEY is not set. Add it to .env and restart npm run dev.",
      });
    }

    const upstream = await fetch(jobDetailUpstreamUrl(jobId, req, ctx), {
      method: "DELETE",
      headers: {
        "X-Employer-Key": AGGREGATOR_KEY,
      },
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      const data = parseUpstreamJson(text);
      return res
        .status(upstream.status)
        .json(
          typeof data === "object" && data !== null
            ? data
            : { detail: text || "Aggregator delete error" },
        );
    }
    return res.status(204).send();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ detail: "Internal server error" });
  }
}

/**
 * @param {number} companyId
 */
async function fetchStaffForCompany(companyId) {
  const url = new URL(AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, ""));
  url.searchParams.set("company_id", String(companyId));
  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "X-Employer-Key": AGGREGATOR_KEY || "",
    },
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

/**
 * @param {string | number} companyIdRaw
 * @param {{ userId: string; email?: string; firstName?: string; lastName?: string }} userCtx
 */
/**
 * @param {string | number} membershipId
 * @param {string} actingUserId
 * @param {"pending"|"member"|"admin"} status
 */
async function patchStaffMembershipStatus(membershipId, actingUserId, status) {
  const normalized = normalizeStaffMembershipStatus(status);
  if (!normalized) {
    return {
      ok: false,
      status: 400,
      data: { detail: "Invalid membership status." },
    };
  }
  const patchBody = { status: normalized };
  if (normalized === "admin") patchBody.is_admin = true;
  if (normalized === "member" || normalized === "pending") {
    patchBody.is_admin = false;
  }
  const url = new URL(
    `${AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, "")}/${encodeURIComponent(String(membershipId))}`,
  );
  url.searchParams.set("external_user_id", String(actingUserId));
  const res = await fetch(url.toString(), {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Employer-Key": AGGREGATOR_KEY || "",
    },
    body: JSON.stringify(patchBody),
  });
  const text = await res.text();
  const data = parseUpstreamJson(text);
  return { ok: res.ok, status: res.status, data, text };
}

async function notifyCompanyAdminsPendingMember(
  companyId,
  requester,
  membershipId,
) {
  const staff = await fetchStaffForCompany(companyId).catch(() => []);
  const adminIds = new Set();
  for (const row of staff) {
    if (!row || typeof row !== "object") continue;
    if (membershipStatusFromRow(row) !== "admin") continue;
    const adminId = String(row.external_user_id ?? "").trim();
    if (adminId && adminId !== String(requester.userId)) adminIds.add(adminId);
  }
  const name = [requester.firstName, requester.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  await Promise.all(
    Array.from(adminIds).map((adminId) =>
      createDjangoNotification({
        recipientId: adminId,
        title: "Company join request",
        message: `employer_join_request:${membershipId}|${name || "A user"} wants to join your company. Open Members to approve.`,
        type: "info",
        metadata: {
          kind: "employer_join_request",
          request_id: String(membershipId),
          company_id: companyId,
          staff_membership_id: membershipId,
        },
      }),
    ),
  );
}

async function postStaffMembershipForUser(companyIdRaw, userCtx, options = {}) {
  const n = Number(companyIdRaw);
  if (!Number.isFinite(n)) {
    return {
      ok: false,
      status: 400,
      data: { detail: "company_id must be a finite number" },
    };
  }
  const url = AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, "");
  const extra = {};
  const status = normalizeStaffMembershipStatus(options.status);
  if (status) extra.status = status;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Employer-Key": AGGREGATOR_KEY || "",
    },
    body: JSON.stringify(buildStaffMembershipBody(n, userCtx, extra)),
  });
  const text = await res.text();
  const data = parseUpstreamJson(text);
  const ok = res.ok || isDuplicateStaffMembershipResponse(res.status, data);
  return { ok, status: res.status, data, text };
}

async function fetchMembershipsForUser(userId) {
  const url = new URL(AGGREGATOR_STAFF_MEMBERSHIPS_ROOT.replace(/\/$/, ""));
  url.searchParams.set("external_user_id", String(userId));
  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "X-Employer-Key": AGGREGATOR_KEY || "",
    },
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

const employerMembershipRouteDeps = {
  requireEmployerAuth,
  aggregatorStaffRoot: AGGREGATOR_STAFF_MEMBERSHIPS_ROOT,
  aggregatorKey: AGGREGATOR_KEY,
  postStaffMembershipForUser,
  patchStaffMembershipStatus,
  fetchStaffForCompany,
  fetchMembershipsForUser,
};

registerEmployerJoinRequestRoutes(app, employerMembershipRouteDeps);
registerEmployerMemberInviteRoutes(app, employerMembershipRouteDeps);
registerCourseAnalyticsRoutes(app, {
  mainApiBase: MAIN_API_BASE,
  extractUserIdFromBearerJwt: (authHeader) => {
    if (!authHeader?.startsWith("Bearer ")) return null;
    return extractUserIdFromBearerJwt(authHeader);
  },
});

registerInterviewRoutes(app, {
  requireUserAuth,
  aggregatorBaseUrl: AGGREGATOR_BASE_URL,
  aggregatorKey: AGGREGATOR_KEY,
  readRequestBodyIntoBuffer,
  parseUpstreamJson,
});

registerAiChatRoutes(app, {
  requireUserAuth,
  readRequestBodyIntoBuffer,
});

export { app };

const __filename = fileURLToPath(import.meta.url);
const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  const server = app.listen(PORT, LISTEN_HOST, () => {
    console.log(
      `[employer-jobs-proxy] http://${LISTEN_HOST}:${PORT} profile=${MAIN_API_BASE}`,
    );
    console.log(
      `[employer-jobs-proxy] aggregator origin=${AGGREGATOR_BASE_URL} (${AGGREGATOR_BASE_SOURCE})`,
    );
    console.log(
      `[employer-jobs-proxy] upstream companies=${AGGREGATOR_COMPANIES_ROOT} staff=${AGGREGATOR_STAFF_MEMBERSHIPS_ROOT} jobs=${AGGREGATOR_EMPLOYER_JOBS_URL}`,
    );
  });
  server.on("error", (err) => {
    if (/** @type {NodeJS.ErrnoException} */ (err).code === "EADDRINUSE") {
      console.error(
        `[employer-jobs-proxy] Port ${PORT} is already in use (leftover \`npm run dev\`?).\n` +
          `  Free it:  lsof -ti :${PORT} | xargs kill\n` +
          `  Or use another port:  EMPLOYER_PROXY_PORT=8788  (and match vite.config.ts proxy target).`,
      );
      process.exit(1);
    }
    throw err;
  });
}
