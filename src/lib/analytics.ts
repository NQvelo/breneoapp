import posthog from "posthog-js";

const DEFAULT_POSTHOG_HOST = "https://eu.i.posthog.com";

let isInitialized = false;
let lastCapturedPath = "";

function maskKey(key: string): string {
  if (key.length <= 10) return "***";
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

function getPostHogConfig(): { apiKey: string; apiHost: string } {
  const apiKey = (import.meta.env.VITE_PUBLIC_POSTHOG_KEY ?? "").trim();
  const apiHost = (
    import.meta.env.VITE_PUBLIC_POSTHOG_HOST || DEFAULT_POSTHOG_HOST
  ).trim();
  return { apiKey, apiHost };
}

/**
 * Initializes PostHog exactly once outside the React render cycle.
 * Works across production (app.breneo.ge, Railway), iOS WebKit, and localhost.
 */
export function initAnalytics(): void {
  if (typeof window === "undefined") return;
  if (isInitialized || posthog.__loaded) {
    return;
  }

  const { apiKey, apiHost } = getPostHogConfig();

  if (!apiKey) {
    if (import.meta.env.DEV) {
      console.warn(
        "[analytics] PostHog disabled: VITE_PUBLIC_POSTHOG_KEY is missing.",
      );
    }
    return;
  }

  posthog.init(apiKey, {
    api_host: apiHost,
    defaults: "2025-05-24",
    persistence: "localStorage+cookie",
    person_profiles: "identified_only",
    autocapture: true,
    // SPA pageviews are emitted explicitly by PostHogPageViewTracker to avoid duplicates.
    capture_pageview: false,
    capture_pageleave: true,
    capture_exceptions: true,
    disable_session_recording: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector:
        "[data-ph-mask], .ph-no-capture, input[type='password'], input[type='email'], input[type='tel']",
    },
    debug: import.meta.env.DEV,
    loaded: (ph) => {
      if (import.meta.env.DEV) {
        console.info("[analytics] PostHog initialized", {
          host: apiHost,
          key: maskKey(apiKey),
          sessionRecordingActive: ph.sessionRecordingStarted(),
          optedOut: ph.has_opted_out_capturing(),
        });
      }
    },
  });

  isInitialized = true;
}

function canCapture(): boolean {
  if (!isInitialized && !posthog.__loaded) return false;
  return !posthog.has_opted_out_capturing();
}

export function capturePageView(pathname: string, search = ""): void {
  if (!canCapture()) return;
  const fullPath = `${pathname}${search}`;
  if (fullPath === lastCapturedPath) return;
  lastCapturedPath = fullPath;

  posthog.capture("$pageview", {
    $current_url: window.location.href,
    pathname,
  });
}

export function identifyUser(
  userId: string | number,
  properties?: Record<string, unknown>,
): void {
  if (!canCapture()) return;
  const distinctId = String(userId).trim();
  if (!distinctId) return;
  posthog.identify(distinctId, properties);
}

export function resetAnalytics(): void {
  if (!isInitialized && !posthog.__loaded) return;
  lastCapturedPath = "";
  posthog.reset();
}

export function trackEvent(
  eventName: string,
  properties?: Record<string, unknown>,
): void {
  if (!canCapture()) return;
  posthog.capture(eventName, properties);
}

export { posthog };
