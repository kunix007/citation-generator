import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { CitationTool } from "@/components/native/CitationTool";
import { renderSection, type PageSection } from "@/components/native/SectionBlocks";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderCopy } from "@/lib/render-copy";
import { SALES_OPEN } from "@/lib/sales";
import checkout from "@/content/checkout.json";

type CheckoutCopy = {
  h1: string;
  heroText?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: PageSection[];
  faq?: { question: string; answer: string }[];
};

export function CheckoutPage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = checkout as CheckoutCopy;
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main" className="price-wrap">
        <article>
        <h1>{copy.h1}</h1>
        {copy.heroText ? <p>{renderCopy(copy.heroText)}</p> : null}
        {!SALES_OPEN ? (
          <p className="coming-note">
            Checkout is not open yet: Plus is listed as coming soon on the{" "}
            <a href="/pricing/">pricing page</a>. Every citation tool on the site is free
            meanwhile, with no account.
          </p>
        ) : null}
        {copy.ctas?.length ? (
          <p className="cta-row">
            {copy.ctas.map((cta) => (
              <a key={cta.label} className={cta.primary ? "primary" : "text-link"} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </p>
        ) : null}
        <CitationTool t={t} />
        {(copy.sections ?? []).map((section) => renderSection(section))}
        {copy.faq?.length ? (
          <section className="page-section" id="checkout-questions">
            <h2>Questions</h2>
            <ul className="faq">
              {copy.faq.map((item) => (
                <li key={item.question}>
                  {/* Open by default: the page's frozen copy must be rendered
                      visible, not folded away in a closed disclosure. */}
                  <details open>
                    <summary>{item.question}</summary>
                    <p>{renderCopy(item.answer)}</p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
              </article>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
