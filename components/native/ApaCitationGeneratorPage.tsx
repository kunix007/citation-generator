import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/apa-citation-generator.json";

export function ApaCitationGeneratorPage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = page as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    sections: PageSection[];
    faq?: { question: string; answer: string }[];
  };
  const toolSection = copy.sections.find((section) => section.id === "tool");
  const sections = copy.sections.filter((section) => section.id !== "tool");
  const questionStart = sections.findIndex((section) =>
    /question/i.test(section.title ?? ""),
  );
  const contentSections =
    questionStart < 0 ? sections : sections.slice(0, questionStart);
  const questionSections =
    questionStart < 0 ? [] : sections.slice(questionStart);
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main">
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
            <p className="tool-note">
              The tool below is preset to APA 7: paste a title or DOI and it returns an APA 7 entry —
              then verify any AI-generated citation against it, field by field.
            </p>
          </div>
          <section id="tool" className="tool-section">
            <CitationTool t={t} />
            {/* P19: the lede and short answer sit under the tool, not above it */}
            {toolSection?.title ? (
              <h2 className="tool-after-title">{toolSection.title}</h2>
            ) : null}
            {toolSection?.body ? <p className="tool-note">{renderCopy(toolSection.body)}</p> : null}
          </section>
        </div>
        {/* P19: the lede, short answer and preset cross-link sit under the tool. */}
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
          <p className="tool-note">
            Citing one webpage in particular? Use the <a href="/cite-a-website/">Cite a website in
            APA 7</a> preset: paste the URL and get the reference plus its in-text citation.
          </p>
          <p className="tool-note">
            Need numbered IEEE style instead? The <a href="/ieee-citation-generator/">IEEE citation
            generator</a> runs the same paste-and-format tool, preset to IEEE.
          </p>
        </div>
        {contentSections.map(renderSection)}
        {questionSections.map(renderSection)}
        {copy.faq && copy.faq.length ? (
          <section className="page-section faq" id="faq">
            <h2>Questions</h2>
            {copy.faq.map((item) => (
              <details key={item.question}>
                <summary>{item.question}</summary>
                <p>{renderCopy(item.answer)}</p>
              </details>
            ))}
          </section>
        ) : null}
        <div className="closing">
          <p>{t.closingLine}</p>
          <p>
            <a href="#tool">{t.closingAction}</a>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
