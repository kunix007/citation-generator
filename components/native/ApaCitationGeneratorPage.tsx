import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-copy";
import { CitationTool } from "@/components/native/CitationTool";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import apa from "@/content/apa-citation-generator.json";

type Item = { title?: string; body?: string };
type Section = { id: string; title?: string; body?: string; items?: Item[] };
type Cta = { label: string; href: string; primary?: boolean };
type Faq = { question: string; answer: string };

// The APA tool-variant page: the frozen copy in content/apa-citation-generator.json,
// rendered with the site's own header, footer, type and section components and the
// browser-side generator the homepage already ships (preset to APA 7).
export function ApaCitationGeneratorPage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = apa as {
    h1: string;
    heroText?: string;
    ctas?: Cta[];
    sections: Section[];
    faq?: Faq[];
  };
  const toolSection = copy.sections.find((section) => section.id === "tool");
  const sections = copy.sections.filter((section) => section.id !== "tool");

  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="content">
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
            {copy.heroText ? <p className="lede">{copy.heroText}</p> : null}
            {copy.ctas?.length ? (
              <p className="cta-row">
                {copy.ctas.map((cta) => (
                  <Link key={cta.href} className={cta.primary ? "primary" : undefined} href={cta.href}>
                    {cta.label}
                  </Link>
                ))}
              </p>
            ) : null}
          </div>
          <section id="tool" className="tool-section">
            {toolSection?.title ? <h2>{toolSection.title}</h2> : null}
            {toolSection?.body ? <p>{renderCopy(toolSection.body)}</p> : null}
            <CitationTool t={t} id="apa-tool" />
          </section>
        </div>
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="page-section">
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body ? <p>{renderCopy(section.body)}</p> : null}
            {section.items?.length ? (
              <ul className="cards">
                {section.items.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    {(item.body ?? "").split("\n\n").map((para) => (
                      <p key={para.slice(0, 48)}>{renderCopy(para)}</p>
                    ))}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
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
        <p className="closing">
          <a href="#tool">Generate your APA citation</a>
        </p>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
