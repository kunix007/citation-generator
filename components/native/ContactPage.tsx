"use client";

import { useState } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { renderCopy } from "@/lib/render-copy";
import { CitationTool } from "@/components/native/CitationTool";
import { uiStringsFor } from "@/lib/ui-strings";
import contact from "@/content/contact.json";

export function ContactPage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = contact as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    sections?: { id: string; title?: string; body?: string; items?: { title: string; body: string }[]; table?: { head?: string[]; rows?: string[][] } }[];
  };
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setStatus(t.contactSending);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") || ""),
          name: String(data.get("name") || ""),
          message: String(data.get("message") || ""),
        }),
      });
      setStatus(res.ok ? t.contactStored : t.contactFailed);
    } catch {
      setStatus(t.contactFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main" className="price-wrap">
        <h1>{copy.h1}</h1>
        {copy.heroText ? <p className="lede">{renderCopy(copy.heroText)}</p> : null}
        {siteConfig.contactEmail ? <p className="updated">Contact: <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a></p> : null}
        {copy.lastUpdated ? (
          <p className="updated">
            Last updated:{" "}
            <time dateTime={copy.lastUpdated}>
              {new Date(`${copy.lastUpdated}T00:00:00`).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </time>
          </p>
        ) : null}
        <form className="contact-form" data-shipsite-contact onSubmit={onSubmit}>
          <label className="field" htmlFor="contact-name">
            <span>{t.contactName}</span>
            <input id="contact-name" name="name" autoComplete="name" />
          </label>
          <label className="field" htmlFor="contact-email">
            <span>{t.contactEmail}</span>
            <input id="contact-email" type="email" name="email" required autoComplete="email" />
          </label>
          <label className="field" htmlFor="contact-message">
            <span>{t.contactMessage}</span>
            <textarea id="contact-message" name="message" required />
          </label>
          <button className="primary" type="submit" aria-busy={busy ? "true" : undefined}>
            {busy ? t.contactSending : t.contactSend}
          </button>
          <p data-shipsite-status role="status" aria-live="polite">
            {status}
          </p>
        </form>
        <CitationTool t={t} id="tool" />
        {(copy.sections ?? []).map((section) => (
          <section key={section.id} id={section.id} className="page-section">
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body ? <p>{renderCopy(section.body)}</p> : null}
            {section.table ? (
              <div className="ss-scroll">
                <table className="copy-table">
                  {section.table.head ? (
                    <thead>
                      <tr>
                        {section.table.head.map((head) => (
                          <th key={head} scope="col">{head}</th>
                        ))}
                      </tr>
                    </thead>
                  ) : null}
                  <tbody>
                    {section.table.rows?.map((row) => (
                      <tr key={row[0]}>
                        {row.map((cell, i) =>
                          i === 0 ? (
                            <th key={i} scope="row">{renderCopy(cell)}</th>
                          ) : (
                            <td key={i}>{renderCopy(cell)}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {(section.items ?? []).map((item) => (
              <div key={item.title} className="legal-item">
                <h3>{item.title}</h3>
                {item.body.split("\n\n").map((para, i) => (
                  <p key={i}>{renderCopy(para)}</p>
                ))}
              </div>
            ))}
          </section>
        ))}
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
