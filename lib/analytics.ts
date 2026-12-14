// The site's one measurement helper (owner-accounts.md "Events"). Every event
// the site reports goes through trackEvent(), at the moment the thing it
// names happens — never on page load. Per event it does three things:
//   1. pushes {name, path, at} onto window.__shipsiteEvents (the site's own
//      event record, readable by QA's checks);
//   2. forwards the event to the analytics platforms the owner connected
//      (lib/site-config.json analyticsTags), production only;
//   3. POSTs it to /api/_site/events, which stores it in D1 — by preference
//      with navigator.sendBeacon, so the report survives the page going away.
// Privacy follows lib/site-config.json runtimePrivacy.analytics:
//   - "aggregate" (the default): no session id, nothing stored in the
//     visitor's browser;
//   - "session": a random 16-hex sid kept in sessionStorage, only after the
//     visitor consented (shipsite-consent === "yes" in localStorage).

export type AnalyticsMode = "aggregate" | "session";

export type AnalyticsTags = {
  ga4?: string | null;
  gtm?: string | { id?: string } | null;
  plausible?: { src?: string; domain?: string } | null;
  cloudflare?: { token?: string } | null;
  clarity?: { id?: string } | null;
} | null;

export type SiteEventName =
  | "task_start"
  | "task_complete"
  | "export"
  | "checkout"
  | "purchase"
  | "upgrade_click"
  | "url_fetch_limit"
  | "page_view";

type RecordedEvent = { name: string; path: string; at: string };

declare global {
  interface Window {
    __shipsiteEvents?: RecordedEvent[];
  }
}

let mode: AnalyticsMode = "aggregate";
let tags: AnalyticsTags = null;
let production = false;
let sid = "";

const SID_PATTERN = /^[0-9a-f]{16}$/;

function randomSid(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Called once per page load by PageViewTracker with the page's config. */
export function configureAnalytics(input: {
  mode?: AnalyticsMode;
  tags?: AnalyticsTags;
  production?: boolean;
}): void {
  mode = input.mode === "session" ? "session" : "aggregate";
  tags = input.tags ?? null;
  production = Boolean(input.production);
  sid = "";
  if (mode !== "session" || typeof window === "undefined") return;
  let consented = false;
  try {
    consented = window.localStorage?.getItem("shipsite-consent") === "yes";
  } catch {
    consented = false;
  }
  if (!consented) return;
  try {
    sid = window.sessionStorage?.getItem("shipsite-sid") || "";
    if (!SID_PATTERN.test(sid)) {
      sid = randomSid();
      window.sessionStorage?.setItem("shipsite-sid", sid);
    }
  } catch {
    sid = "";
  }
}

export function analyticsSessionId(): string {
  return mode === "session" ? sid : "";
}

/** Report one named event at the moment it happens. */
export function trackEvent(name: SiteEventName, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const at = new Date().toISOString();
  const path = window.location.pathname;
  window.__shipsiteEvents = window.__shipsiteEvents || [];
  window.__shipsiteEvents.push({ name, path, at });

  // Forward to the owner's connected analytics platforms, production only.
  if (production) {
    const w = window as unknown as {
      gtag?: (...args: unknown[]) => void;
      plausible?: (...args: unknown[]) => void;
      clarity?: (...args: unknown[]) => void;
    };
    const payload = props ?? {};
    if ((tags?.ga4 || tags?.gtm) && typeof w.gtag === "function") w.gtag("event", name, payload);
    if (tags?.plausible && typeof w.plausible === "function") w.plausible(name, { props: payload });
    if (tags?.clarity && typeof w.clarity === "function") {
      w.clarity("event", name);
      w.clarity("set", "funnel_step", name);
    }
  }

  const body = JSON.stringify({ name, path, props: props ?? {}, sid: analyticsSessionId() });
  try {
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      });
    }
  } catch {
    // Measurement never breaks the thing it measures.
  }
}
