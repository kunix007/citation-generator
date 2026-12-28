import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/harvard-referencing-generator.json";

export function HarvardReferencingGeneratorPage() {
  const t = uiStringsFor(siteConfig.language);
  // Scan structure for the tool's point list: each item reads as
  // title → gold lead → supporting detail. The split is presentational only
  // (first sentence, skipping periods inside quotes and [link](target)
  // targets) — the frozen copy itself is never reworded.
  const splitLead = (body: string): { lead: string; rest?: string } => {
    let link = false;
    let paren = false;
    for (let i = 0; i < body.length - 1; i += 1) {
      const ch = body[i];
      if (ch === "[" && body.slice(i).match(/^\[[^\]]*\]\(/)) link = true;
      if (ch === "(") paren = true;
      if (ch === ")") paren = false;
      if (ch === "]" && link) {
        link = false;
        // skip the markdown target "(...)" right after the link text
        const target = body.slice(i + 1).match(/^\([^)]*\)/);
        if (target) i += target[0].length;
        continue;
      }
      if (link || paren) continue;
      if (ch === "." && body[i + 1] === " ") {
        // not a sentence end when it closes a quoted abbreviation ('2nd edn.',)
        if (body.slice(i + 2).match(/^'[),.:;]/)) continue;
        return { lead: body.slice(0, i + 1), rest: body.slice(i + 2) };
      }
    }
    return { lead: body };
  };

  const copy = page as {
    h1: string;
    heroHint?: string;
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
            {copy.heroHint ? <p className="tool-note">{renderCopy(copy.heroHint)}</p> : null}
          </div>
          <section id="tool" className="tool-section">
            <CitationTool t={t} defaultStyle="harvard" />
            {/* P19: the lede and short answer sit under the tool, not above it */}
            {toolSection?.title ? <h2 className="tool-after-title">{toolSection.title}</h2> : null}
            {toolSection?.body ? <p className="tool-note">{renderCopy(toolSection.body)}</p> : null}
            {toolSection?.items?.length ? (
              <ul className="cards">
                {toolSection.items.map((item) => {
                  const { lead, rest } = splitLead(item.body || "");
                  return (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      {lead ? <p className="card-lead">{renderCopy(lead)}</p> : null}
                      {rest ? <p className="card-detail">{renderCopy(rest)}</p> : null}
                    </li>
                  );
                })}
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
              <details key={item.question}>
                <summary>{item.question}</summary>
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
