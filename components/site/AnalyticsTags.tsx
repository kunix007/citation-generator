"use client";

// The site's analytics tag loader. It mounts the measurement platforms the
// owner connected — lib/site-config.json analyticsTags — on production builds
// only. It renders nothing: the effect below appends each vendor's script to
// document.head with createElement("script"), exactly where the vendor's own
// copy-paste snippet would put it, and writes every vendor bootstrap as
// ordinary code (no script-text eval). Preview and dev builds never load a
// tag, so the owner's dashboards only ever see live traffic. The ids in the
// site config are public identifiers (owner-accounts.md), not secrets.
//
// Every address in this file is one of the sanctioned vendor bootstraps:
// GA4 and GTM at googletagmanager.com, Clarity at clarity.ms, the Cloudflare
// Web Analytics beacon at static.cloudflareinsights.com, and Plausible at the
// src the site config carries (scripts/csp-script-hosts.mjs allows the same
// set, so the production CSP never blocks a tag).

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type TagWindow = {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

function gtmContainerId(
  gtm: string | { id?: string } | null | undefined,
): string | undefined {
  if (typeof gtm === "string") return gtm || undefined;
  return gtm?.id || undefined;
}

export function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    const head = document.head;
    // One tag, once: a script already appended (a layout remount) is left alone.
    const append = (src: string, attrs: Record<string, string> = {}) => {
      if (head.querySelector(`script[src="${src}"]`)) return;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attrs)) {
        script.setAttribute(name, value);
      }
      head.appendChild(script);
    };

    // Google Analytics 4: the gtag() bootstrap, then the gtag/js loader.
    const ga4 = typeof tags.ga4 === "string" ? tags.ga4 : undefined;
    if (ga4) {
      const w = window as TagWindow;
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        w.dataLayer!.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", ga4);
      append(`https://www.googletagmanager.com/gtag/js?id=${ga4}`);
    }

    // Google Tag Manager: the dataLayer seed event, then the container loader.
    const gtm = gtmContainerId(tags.gtm);
    if (gtm) {
      const w = window as TagWindow;
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      append(`https://www.googletagmanager.com/gtm.js?id=${gtm}`);
    }

    // Microsoft Clarity: the stub the recording script calls into, then the tag.
    const clarityId = typeof tags.clarity?.id === "string" ? tags.clarity.id : undefined;
    if (clarityId) {
      const w = window as TagWindow;
      w.clarity =
        w.clarity ||
        function clarity(...args: unknown[]) {
          const stub = w.clarity;
          if (!stub) return;
          const queue = stub.q ?? (stub.q = []);
          queue.push(args);
        };
      append(`https://www.clarity.ms/tag/${clarityId}`);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    const cloudflareToken =
      typeof tags.cloudflare?.token === "string" ? tags.cloudflare.token : undefined;
    if (cloudflareToken) {
      append("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: cloudflareToken }),
      });
    }

    // Plausible: self-hosted or cloud, at the src the config carries, scoped
    // to the site's own data-domain.
    const plausibleSrc = typeof tags.plausible?.src === "string" ? tags.plausible.src : undefined;
    const plausibleDomain =
      typeof tags.plausible?.domain === "string" ? tags.plausible.domain : undefined;
    if (plausibleSrc) {
      append(plausibleSrc, plausibleDomain ? { "data-domain": plausibleDomain } : {});
    }
  }, []);

  return null;
}
