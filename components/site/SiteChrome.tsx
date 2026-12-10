"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import config from "@/lib/site-config.json";

const site = config as SiteConfig;

export function SiteHeader({ config: given }: { config: SiteConfig }) {
  const pathname = usePathname() || "/";
  const nav = given.nav;
  const [open, setOpen] = useState(false);
  return (
    <header className="bar">
      <Link href="/" className="brand">
        {given.brandLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={given.brandLogo} alt="" width={28} height={28} />
        ) : (
          <span className="mark" aria-hidden="true" />
        )}
        <span>{given.brandName}</span>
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
      <button type="button" className="menu-btn" aria-expanded={open} aria-controls="phone-nav" onClick={() => setOpen((v) => !v)}>
        {open ? "Close" : "Menu"}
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

export function SiteFooter({ config: given = site }: { config?: SiteConfig }) {
  const groups = given.footerGroups ?? [];
  return (
    <footer className="foot">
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
      {given.footerNote ? <p className="fine">{given.footerNote}</p> : null}
    </footer>
  );
}
