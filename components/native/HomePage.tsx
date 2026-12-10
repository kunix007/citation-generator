import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-copy";
import { CitationTool } from "@/components/native/CitationTool";
import { uiStringsFor } from "@/lib/ui-strings";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import home from "@/content/home.json";

type Section = {
  id: string;
  title?: string;
  body?: string;
  items?: { title?: string; body?: string }[];
  steps?: { title?: string; body?: string }[];
};

export function HomePage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = home as {
    h1: string;
    heroText?: string;
    sections: Section[];
    faq?: { question: string; answer: string }[];
  };
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="content">
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
            {copy.heroText ? <p className="lede">{copy.heroText}</p> : null}
          </div>
          <CitationTool t={t} />
        </div>
        {copy.sections.map((section) => (
          <section key={section.id} id={section.id} className="page-section">
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body ? <p>{renderCopy(section.body)}</p> : null}
            {section.steps ? (
              <ol className="steps">
                {section.steps.map((step) => (
                  <li key={step.title}>
                    <strong>{step.title}</strong>
                    <span>{renderCopy(step.body || "")}</span>
                  </li>
                ))}
              </ol>
            ) : null}
            {section.items ? (
              <ul className="cards">
                {section.items.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <span>{renderCopy(item.body || "")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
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
