import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { renderCopy } from "@/lib/render-copy";

type Copy = {
  h1?: string;
  title?: string;
  description?: string;
  sections?: { id: string; title?: string; body?: string }[];
};

type Props = {
  path: string;
  copy: Copy;
  /** An optional related-pages note a route adds under its own sections. */
  related?: ReactNode;
};

export function LegalPage({ path, copy, related }: Props) {
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="content" className="legal">
        <h1>{copy.h1 || copy.title}</h1>
        {(copy.sections ?? []).map((section) => (
          <section key={section.id} id={section.id}>
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body
              ? section.body.split("\n\n").map((para) => <p key={para.slice(0, 48)}>{renderCopy(para)}</p>)
              : null}
          </section>
        ))}
        {related ? <div className="related-pages">{related}</div> : null}
        <p>
          <a href="/#tool">Format a reference</a>
        </p>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
