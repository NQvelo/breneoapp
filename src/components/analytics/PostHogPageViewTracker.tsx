import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { capturePageView } from "@/lib/analytics";

/**
 * Emits a deduplicated PostHog `$pageview` event on initial load and SPA navigation.
 */
export function PostHogPageViewTracker(): null {
  const location = useLocation();

  useEffect(() => {
    capturePageView(location.pathname, location.search);
  }, [location.pathname, location.search]);

  return null;
}
