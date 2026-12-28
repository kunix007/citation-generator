import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection, type SectionItem } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/bibliography-generator.json";

export function BibliographyGeneratorPage() {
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
          </div>
          <section id="tool" className="tool-section">
            <CitationTool t={t} />
            {/* P19: the lede and short answer sit under the tool, not above it */}
            {toolSection?.title ? <h2 className="tool-after-title">{toolSection.title}</h2> : null}
            {toolSection?.body ? <p className="tool-note">{renderCopy(toolSection.body)}</p> : null}
            {toolSection?.table ? (
              <div className="ss-scroll">
                <table className="copy-table">
                  <thead>
                    <tr>
                      {toolSection.table.head?.map((head) => (
                        <th key={head} scope="col">{head}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {toolSection.table.rows?.map((row) => (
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
            {toolSection?.items?.length ? (
              <ul className="points">
                {toolSection.items.map((item: SectionItem) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <span>{renderCopy(item.body || "")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </div>
        {/* P19: the lede and short answer sit under the tool, on the content line. */}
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
