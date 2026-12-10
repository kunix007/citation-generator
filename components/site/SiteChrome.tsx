"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { PageViewReporter, installShipsiteFunnel, recordEvent } from "@/lib/events";

function FunnelInstaller() {
  useEffect(() => {
    installShipsiteFunnel();
  }, []);
  return null;
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname() || currentPath || "/";
  const nav = config.nav ?? [];
  const [open, setOpen] = useState(false);
  return (
    <header className="bar">
      <PageViewReporter />
      <FunnelInstaller />
      <Link href="/" className="brand">
        {config.brandLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="brand-logo" src={config.brandLogo} alt="" width={28} height={28} />
        ) : (
          <span className="mark" aria-hidden="true" />
        )}
        <span>{config.brandName}</span>
      </Link>
      <nav className="desk-nav" aria-label="Primary">
        {nav.map((item) => {
          const current = pathname === item.href || pathname === item.href.replace(/\/$/, "");
          const pricing = item.href === "/pricing" || item.href === "/pricing/";
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              onClick={pricing ? () => recordEvent("upgrade_click", { moment: "nav" }) : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <button type="button" className="menu-btn" aria-expanded={open} aria-controls="phone-nav" onClick={() => setOpen((v) => !v)}>
        {open ? "Close" : "Menu"}
      </button>
      {open ? (
        <nav id="phone-nav" className="phone-nav" aria-label="Primary">
          {nav.map((item) => {
            const pricing = item.href === "/pricing" || item.href === "/pricing/";
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  setOpen(false);
                  if (pricing) recordEvent("upgrade_click", { moment: "nav" });
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="foot-inner">
        <div className="foot-grid">
          {groups.map((group) => (
            <div key={group.title}>
              <p className="foot-title">{group.title}</p>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {config.footerNote ? <p className="foot-note">{config.footerNote}</p> : null}
      </div>
    </footer>
  );
}
