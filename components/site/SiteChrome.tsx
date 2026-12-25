"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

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
      <a className="skip" href="#main">{uiStringsFor(config.language).skip}</a>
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
          return (
            <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined}>
              {item.label}
            </Link>
          );
        })}
      </nav>
      {/* Free-first launch: no sign-in control of any kind while the site is
      free to use without an account (the platform floor free_first_entry_points).
      The auth surface stays wired in the Worker, so the header's account area
      returns here the moment sign-in is connected. */}
      <button type="button" className="menu-btn" aria-expanded={open} aria-controls="phone-nav" onClick={() => setOpen((v) => !v)}>
        {open ? uiStringsFor(config.language).menuClose : uiStringsFor(config.language).menuOpen}
      </button>
      {open ? (
        <nav id="phone-nav" className="phone-nav" aria-label="Primary">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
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
        {config.contactEmail ? (
          <p className="foot-note">
            Contact: <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
          </p>
        ) : null}
        {config.footerNote ? <p className="foot-note">{config.footerNote}</p> : null}
      </div>
    </footer>
  );
}
