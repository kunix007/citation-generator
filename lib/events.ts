"use client";

import { useEffect } from "react";
import siteConfig from "@/lib/site-config.json";

type EventName =
  | "task_start"
  | "task_complete"
  | "task_error"
  | "export"
  | "checkout"
  | "upgrade_click"
  | "page_view"
  | "tool_job"
  | "cta_click"
  | "paywall_shown";

type AnalyticsTags = {
  ga4?: string | null;
  plausible?: string | { domain?: string } | null;
  clarity?: string | null;
  cloudflare?: { token?: string } | null;
  gtm?: string | null;
} | null;

const config = siteConfig as {
  analyticsTags?: AnalyticsTags;
  runtimePrivacy?: { analytics?: string };
};

function hostBlocked() {
  if (typeof window === "undefined") return true;
  const host = window.location.hostname;
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".workers.dev") ||
    host.includes("shipsite-preview")
  );
}

function tags(): AnalyticsTags {
  return config.analyticsTags ?? null;
}

function sessionId(): string | null {
  if (config.runtimePrivacy?.analytics !== "session") return null;
  if (typeof window === "undefined") return null;
  const key = "shipsite_sid";
  let sid = window.sessionStorage.getItem(key);
  if (!sid || !/^[0-9a-f]{16}$/.test(sid)) {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    sid = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
    window.sessionStorage.setItem(key, sid);
  }
  return sid;
}

function post(name: string, props: Record<string, unknown>) {
  const body = JSON.stringify({
    name,
    path: typeof window === "undefined" ? "/" : window.location.pathname,
    props,
    occurred_at: new Date().toISOString(),
    sid: sessionId(),
  });
  const url = "/api/_site/events";
  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon(url, blob)) return;
  }
  void fetch(url, { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
}

function mirror(name: string, props: Record<string, unknown>) {
  if (hostBlocked()) return;
  const loaded = tags();
  if (!loaded) return;
  const w = window as Window & {
    gtag?: (...args: unknown[]) => void;
    plausible?: (event: string, options?: { props?: Record<string, unknown> }) => void;
    clarity?: (command: string, ...args: unknown[]) => void;
  };
  if (loaded.ga4 && typeof w.gtag === "function") w.gtag("event", name, props);
  if (loaded.plausible && typeof w.plausible === "function") w.plausible(name, { props });
  if (loaded.clarity && typeof w.clarity === "function") w.clarity("event", name);
}

export function recordEvent(name: EventName, props: Record<string, unknown> = {}) {
  const payload = { ...props };
  post(name, payload);
  mirror(name, payload);
}

function entranceProps() {
  const referrer = document.referrer;
  let external = !referrer;
  if (referrer) {
    try {
      external = new URL(referrer).host !== window.location.host;
    } catch {
      external = true;
    }
  }
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const reload = nav?.type === "reload";
  return { entrance: external && !reload };
}

export function PageViewReporter() {
  useEffect(() => {
    const key = "__shipsiteViewed";
    const store = window as unknown as { [key: string]: Set<string> };
    const seen = store[key] ?? new Set<string>();
    store[key] = seen;
    const path = window.location.pathname;
    if (seen.has(path)) return;
    seen.add(path);
    recordEvent("page_view", entranceProps());
  }, []);
  return null;
}

export function installShipsiteFunnel() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root.dataset.shipsiteFunnel === "1") return;
  root.dataset.shipsiteFunnel = "1";

  function tagsOf(el: Element) {
    const read = (name: string) => el.getAttribute(name) || undefined;
    return {
      offer: read("data-shipsite-offer"),
      variant: read("data-shipsite-variant"),
      moment: read("data-shipsite-moment"),
      plan: read("data-shipsite-plan"),
    };
  }

  function shown(el: Element) {
    const box = el.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity || 1) > 0;
  }

  const showing = new WeakSet<Element>();
  function scan() {
    document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => {
      const now = shown(el);
      if (now && !showing.has(el)) {
        showing.add(el);
        recordEvent("paywall_shown", tagsOf(el));
      } else if (!now && showing.has(el)) {
        showing.delete(el);
      }
    });
  }

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element | null;
      const el = target?.closest?.("[data-shipsite-cta]");
      if (!el) return;
      recordEvent("cta_click", tagsOf(el));
    },
    true,
  );

  let pending = false;
  function later() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      scan();
    });
  }
  new MutationObserver(later).observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["hidden", "class", "style", "open", "data-state", "aria-hidden"],
  });
  scan();
}
