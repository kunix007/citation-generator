import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import page from "@/content/how-to-cite-a-youtube-video.json";

type PageCta = { label: string; href: string; primary?: boolean };

// Content-only guide page, in the same family as /annotated-bibliography/: no
// tool, sign-in or price. The frozen copy's "The same video, cited three ways"
// section ends in a colon and promises the three complete citations side by
// side, so it renders below its body as a real table — the first video ever
// uploaded to YouTube ("Me at the zoo", jawed, April 23, 2005) written as APA
// 7, MLA 9 and Chicago each require, matching the field-by-field rules the
// sections below work out. Every example is reproduced by the URL-paste
// generator the copy links.
export function HowToCiteAYoutubeVideoPage() {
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
          section.id === "three-styles" ? (
            <section key={section.id} id={section.id} className="page-section">
              {section.title ? <h2>{section.title}</h2> : null}
              {section.body ? <p>{renderCopy(section.body)}</p> : null}
              <div className="ss-scroll">
                <table className="copy-table">
                  <thead>
                    <tr>
                      <th scope="col">Style</th>
                      <th scope="col">The video &ldquo;Me at the zoo&rdquo;, cited</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">APA 7</th>
                      <td>
                        jawed. (2005, April 23). <em>Me at the zoo</em> [Video]. YouTube.{" "}
                        https://www.youtube.com/watch?v=jNQXAC9IVRw
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">MLA 9</th>
                      <td>
                        jawed. &ldquo;Me at the Zoo.&rdquo; <em>YouTube</em>, 23 Apr. 2005,{" "}
                        www.youtube.com/watch?v=jNQXAC9IVRw.
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Chicago (bibliography)</th>
                      <td>
                        jawed. &ldquo;Me at the Zoo.&rdquo; YouTube video, 0:19. April 23, 2005.{" "}
                        https://www.youtube.com/watch?v=jNQXAC9IVRw.
                      </td>
                    </tr>
                  </tbody>
                </table>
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
            Ready to cite your video?{" "}
            <a href="/apa-citation-generator/">Paste its URL into the APA citation generator</a>, or
            into the <a href="/">citation generator</a> for APA 7, MLA 9 and Chicago side by side —
            the uploader, upload date and title come straight off the video&apos;s page, and a
            missing field comes back as a bracket to check, not a guess.
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
