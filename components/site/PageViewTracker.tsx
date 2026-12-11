"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { configureAnalytics, trackEvent, type AnalyticsMode, type AnalyticsTags } from "@/lib/analytics";

/**
 * The site's page_view reporter, mounted by PageRenderer on every page. It
 * configures the measurement helper with the page's privacy mode and the
 * owner's analytics tags, then reports page_view once per load, at the
 * moment the page is actually seen — never before hydration.
 */
export function PageViewTracker({
  mode,
  tags,
  production,
}: {
  mode?: AnalyticsMode;
  tags?: AnalyticsTags;
  production: boolean;
}) {
  const pathname = usePathname();

  useEffect(() => {
    configureAnalytics({ mode, tags, production });
  }, [mode, tags, production]);

  useEffect(() => {
    if (!pathname) return;
    // Entrance: the visitor arrived from outside the site (empty referrer or
    // another host) and this load is not a reload of the same page.
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    const reload = navigation?.type === "reload";
    const ref = document.referrer;
    let refHost = "";
    let fromOutside = !ref;
    if (ref) {
      try {
        const origin = new URL(ref);
        refHost = origin.host;
        fromOutside = origin.host !== window.location.host;
      } catch {
        fromOutside = true;
      }
    }
    const utm = new URLSearchParams(window.location.search).get("utm_source") || "";
    const props: Record<string, unknown> = { referrer: fromOutside ? refHost : "" };
    if (!reload && fromOutside) props.entrance = true;
    if (utm) props.utm_source = utm;
    trackEvent("page_view", props);
  }, [pathname]);

  return null;
}
