/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Breneo product API — same role as `VITE_API_BASE_URL`. */
  readonly VITE_BRENEO_API_BASE_URL?: string;
  readonly VITE_API_BASE_URL?: string;
  /**
   * Dev only: use same-origin `/api/*` (Vite proxy) for the main Breneo API instead of
   * `VITE_API_BASE_URL` / Railway. Helps when that remote host does not resolve locally.
   */
  readonly VITE_DEV_SAME_ORIGIN_BRENEO_API?: string;
  /**
   * Public job aggregator (search, job detail, in-app applications).
   * Deploy as NEXT_PUBLIC_JOB_AGGREGATOR_URL → set this VITE_* name in CI (see .env.example).
   */
  readonly VITE_NEXT_PUBLIC_JOB_AGGREGATOR_URL?: string;
  /** Legacy alias — prefer `VITE_NEXT_PUBLIC_JOB_AGGREGATOR_URL`. */
  readonly VITE_JOB_AGGREGATOR_BASE_URL?: string;
  readonly VITE_JOB_API_BASE_URL?: string;
  /**
   * Employer dashboard BFF origin (`/api/employer/companies`, `/api/employer/jobs`, …).
   * Same as `VITE_EMPLOYER_BFF_URL`. Leave unset only when the SPA host runs `production.mjs` (same-origin proxy).
   */
  readonly VITE_EMPLOYER_JOBS_API_BASE_URL?: string;
  /** Alias of `VITE_EMPLOYER_JOBS_API_BASE_URL` (deployed Node `employer-jobs-proxy`, not the raw aggregator URL). */
  readonly VITE_EMPLOYER_BFF_URL?: string;
  /**
   * Comma-separated hostnames (no scheme) that serve a static SPA without `/api/employer/*`.
   * Those hosts use the employer BFF for `/api/app/*`. `app.breneo.ge`, `dashboard.breneo.ge`, and `*.github.io` are built in.
   */
  readonly VITE_STATIC_EMPLOYER_DASHBOARD_HOSTS?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_MEASUREMENT_ID?: string;
  readonly VITE_FIREBASE_VAPID_KEY?: string;
  /** PostHog public project API key (phc_...). Never put a personal API key (phx_...) here. */
  readonly VITE_PUBLIC_POSTHOG_KEY?: string;
  /** PostHog ingestion host (e.g. https://eu.i.posthog.com). */
  readonly VITE_PUBLIC_POSTHOG_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __APP_VERSION__: string;
