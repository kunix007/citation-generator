import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { inline } from "@/components/Layout";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/cite-a-journal-article.json";

type PageCta = { label: string; href: string; primary?: boolean };

export function CiteAJournalArticlePage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = page as {
    h1: string;
    toolHint?: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: PageCta[];
    sections: PageSection[];
    faq?: { question: string; answer: string }[];
  };
  const questionStart = copy.sections.findIndex((section) =>
    /question/i.test(section.title ?? ""),
  );
  const contentSections =
    questionStart < 0
      ? copy.sections
      : copy.sections.slice(0, questionStart);
  const questionSections =
    questionStart < 0 ? [] : copy.sections.slice(questionStart);
  const cta = copy.ctas?.[0];
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main">
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
            {/* One short hint after the H1, as the plan asks; the shared tool-note class. */}
            {copy.toolHint ? <p className="tool-note">{copy.toolHint}</p> : null}
          </div>
          {/* The site's citation engine, this page's own tool anchor. */}
          <section id="tool" className="tool-section">
            <CitationTool t={t} />
            <p className="tool-note">
              Citing a webpage instead of a journal article? Use the{" "}
              <a href="/cite-a-website/">Cite a website in APA 7</a> preset — paste the URL.
            </p>
          </section>
        </div>
        {/* P19: the lede and call to action sit under the tool, not above it. */}
        <div className="lede-col">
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
          {cta ? (
            <p className="closing">
              <a className="primary" href={cta.href}>
                {cta.label}
              </a>
            </p>
          ) : null}
        </div>
        {contentSections.map(renderSection)}
        <div className="closing">
          <p>{t.closingLine}</p>
          <p>
            <a href="#tool">{t.closingAction}</a>
          </p>
        </div>
        {questionSections.map(renderSection)}
        {copy.faq && copy.faq.length ? (
          <section className="page-section faq" id="faq">
            <h2>Questions</h2>
            {copy.faq.map((item) => (
              // Rendered open: frozen copy is only counted when it is visible.
              <details key={item.question} open>
                <summary>{inline(item.question)}</summary>
                <p>{renderCopy(item.answer)}</p>
              </details>
            ))}
          </section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
