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
    heroText?: string;
    lastUpdated?: string;
    sections: PageSection[];
    faq?: { question: string; answer: string }[];
  };
  const toolSection = copy.sections.find((section) => section.id === "tool");
  const sections = copy.sections.filter((section) => section.id !== "tool");
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main">
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
            {copy.heroText ? <p className="lede">{copy.heroText}</p> : null}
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
          <section id="tool" className="tool-section">
            {toolSection?.title ? <h2>{toolSection.title}</h2> : null}
            {toolSection?.body ? <p className="tool-note">{renderCopy(toolSection.body)}</p> : null}
            <CitationTool t={t} />
          </section>
        </div>
        {sections.map(renderSection)}
        {copy.faq && copy.faq.length ? (
          <section className="page-section" id="faq">
            <h2>Questions</h2>
            {copy.faq.map((item) => (
              <details key={item.question}>
                <summary>{item.question}</summary>
                <p>{renderCopy(item.answer)}</p>
              </details>
            ))}
          </section>
        ) : null}
        <p className="closing">
          <a href="#tool">{t.startFormat}</a>
        </p>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
