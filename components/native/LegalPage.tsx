import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { renderCopy } from "@/lib/render-copy";

type Copy = {
  h1?: string;
  title?: string;
  description?: string;
  heroText?: string;
  lastUpdated?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: { id: string; title?: string; body?: string; items?: { title: string; body: string }[]; table?: { head?: string[]; rows?: string[][] } }[];
  faq?: { question: string; answer: string }[];
};

type Props = {
  path: string;
  copy: Copy;
  /** An optional related-pages note a route adds under its own sections. */
  related?: ReactNode;
};

/** Routes the free-first launch has: a legal page never links a route the site does not have. */
const ALLOWED_HREF = /^\/$|^#|^\/(contact|privacy|terms|cookies|refund|pricing|apa-citation-generator|bibliography-generator)\/?$/;

function paragraphs(text: string): ReactNode[] {
  return text.split("\n\n").map((para, i) => <p key={i}>{renderCopy(para)}</p>);
}

export function LegalPage({ path, copy, related }: Props) {
  const ctas = (copy.ctas ?? []).filter((cta) => ALLOWED_HREF.test(cta.href));
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main" className="legal">
        <h1>{copy.h1 || copy.title}</h1>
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
        {ctas.length ? (
          <p className="legal-ctas">
            {ctas.map((cta, i) => (
              <span key={cta.href}>
                {i > 0 ? " " : null}
                <a href={cta.href}>{cta.label}</a>
              </span>
            ))}
          </p>
        ) : null}
        {(copy.sections ?? []).map((section) => (
          <section key={section.id} id={section.id}>
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body ? paragraphs(section.body) : null}
            {section.table ? (
              <div className="ss-scroll">
                <table className="copy-table">
                  {section.table.head ? (
                    <thead>
                      <tr>
                        {section.table.head.map((head) => (
                          <th key={head} scope="col">
                            {head}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  ) : null}
                  <tbody>
                    {section.table.rows?.map((row) => (
                      <tr key={row[0]}>
                        {row.map((cell, i) =>
                          i === 0 ? (
                            <th key={i} scope="row">
                              {renderCopy(cell)}
                            </th>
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
                {paragraphs(item.body)}
              </div>
            ))}
          </section>
        ))}
        {copy.faq && copy.faq.length ? (
          <section id="faq">
            <h2>Questions</h2>
            {copy.faq.map((item) => (
              <div key={item.question} className="legal-item">
                <h3>{item.question}</h3>
                {paragraphs(item.answer)}
              </div>
            ))}
          </section>
        ) : null}
        {related ? <div className="related-pages">{related}</div> : null}
        <p>
          <a href="/#tool">Format a reference</a>
        </p>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
