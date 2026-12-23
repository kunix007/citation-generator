import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/annotated-bibliography.json";

type PageCta = { label: string; href: string; primary?: boolean };

// The post-launch guide: content only, no tool, sign-in or price. The frozen
// copy's APA 7 example section ends in a colon and promises a complete entry,
// so it renders below its body as an entry card — a real journal article
// written as APA 7 requires, with the annotation as the block beneath it and
// a link to the page that builds that reference's fields.
export function AnnotatedBibliographyPage() {
  const copy = page as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: PageCta[];
    sections: PageSection[];
    faq?: { question: string; answer: string }[];
  };
  const cta = copy.ctas?.[0];
  const cta2 = copy.ctas?.[1];
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main">
        <article>
        <div className="first">
          <div className="lede-col">
            <h1>{copy.h1}</h1>
            {copy.heroText ? <p className="lede">{renderCopy(copy.heroText)}</p> : null}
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
            {cta2 ? (
              <p className="closing">
                <a href={cta2.href}>{cta2.label}</a>
              </p>
            ) : null}
          </div>
        </div>
        {copy.sections.map((section) =>
          section.id === "apa7-example" ? (
            <section key={section.id} id={section.id} className="page-section">
              {section.title ? <h2>{section.title}</h2> : null}
              {section.body ? <p>{renderCopy(section.body)}</p> : null}
              <div className="ss-scroll">
                <blockquote className="entry-card">
                  <p className="entry-ref">
                    Kaplan, A. M., &amp; Haenlein, M. (2010). Users of the world, unite! The challenges
                    and opportunities of Social Media. <em>Business Horizons, 53</em>(1), 59&ndash;68.{" "}
                    https://doi.org/10.1016/j.bushor.2009.09.003
                  </p>
                  <p>
                    Kaplan and Haenlein sort social media into classes &mdash; collaborative projects,
                    blogs, content communities, social networking sites, virtual worlds &mdash; and set
                    out how businesses can work with each one.
                  </p>
                  <p>
                    The article is one of the most cited early overviews of social media, written by two
                    business-school authors from published cases rather than original survey data, so
                    its platform-specific detail ages fast.
                  </p>
                  <p>
                    Use it to back a claim that social media strategy has to fit the platform type, or
                    as a social-science source a grader recognises. For how each field of the reference
                    above is built, see{" "}
                    <a href="/cite-a-journal-article/">how to cite a journal article</a>.
                  </p>
                </blockquote>
              </div>
            </section>
          ) : (
            renderSection(section)
          ),
        )}
        {copy.faq && copy.faq.length ? (
          <section className="page-section faq" id="faq">
            <h2>Questions</h2>
            {copy.faq.map((item) => (
              // Rendered open: frozen copy is only counted when it is visible.
              <details key={item.question} open>
                <summary>{item.question}</summary>
                <p>{renderCopy(item.answer)}</p>
              </details>
            ))}
          </section>
        ) : null}
        <div className="closing">
          <p>
            Ready to build the list?{" "}
            <a href="/bibliography-generator/">
              Paste a DOI, ISBN or URL into the bibliography generator
            </a>
            , pick APA 7, MLA 9, Chicago or Harvard, and add your own annotation under each entry it
            formats.
          </p>
        </div>
              </article>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
