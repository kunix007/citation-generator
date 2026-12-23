import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import home from "@/content/home.json";

export function HomePage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = home as {
    h1: string;
    toolHint?: string;
    heroText?: string;
    lastUpdated?: string;
    sections: PageSection[];
    faq?: { question: string; answer: string }[];
  };
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main">
        <article>
        {/* First screen: the proof-red band carries the title, the workbench and
            one intro line under the tool (P19: nothing else above the tool). */}
        <div className="ss-hero">
          <div className="ss-hero-head">
            <h1>{copy.h1}</h1>
          </div>
          <div className="ss-hero-tool">
            <CitationTool t={t} />
          </div>
          <div className="ss-hero-intro">
            {copy.heroText ? <p>{renderCopy(copy.heroText)}</p> : null}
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
          </div>
        </div>
        {copy.sections.map(renderSection)}
        {copy.faq && copy.faq.length ? (
          <section className="page-section faq" id="faq">
            <h2>Questions</h2>
            {copy.faq.map((item) => (
              <div className="faq-item" key={item.question}>
                <h3>{item.question}</h3>
                <p>{renderCopy(item.answer)}</p>
              </div>
            ))}
          </section>
        ) : null}
              </article>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
