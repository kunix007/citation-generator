import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/chicago-citation-generator.json";

export function ChicagoCitationGeneratorPage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = page as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    sections: PageSection[];
    ctas?: { label: string; href: string; primary?: boolean }[];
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
  const cta = copy.ctas?.[0];
  const cta2 = copy.ctas?.[1];
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main">
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
          </div>
          <section id="tool" className="tool-section">
            <CitationTool t={t} defaultStyle="chicago" />
            {/* P19: the lede and short answer sit under the tool, not above it */}
            {toolSection?.title ? <h2 className="tool-after-title">{toolSection.title}</h2> : null}
            {toolSection?.body ? <p className="tool-note">{renderCopy(toolSection.body)}</p> : null}
            {toolSection?.items?.length ? (
              <ul className="points">
                {toolSection.items.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <span>{renderCopy(item.body || "")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </div>
        {/* P19: the lede and short answer sit under the tool, not above it. */}
        <div className="lede-col">
          {copy.heroText ? <p className="lede">{copy.heroText}</p> : null}
          {cta ? (
            <p className="closing">
              <a className="primary" href={cta.href}>
                {cta.label}
              </a>
            </p>
          ) : null}
          {cta2 ? (
            <p className="closing">
              <a href={cta2.href}>{cta2.label}</a>
            </p>
          ) : null}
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
            Need numbered IEEE style instead? The <a href="/ieee-citation-generator/">IEEE citation
            generator</a> presets this same paste-and-format tool to IEEE.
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
