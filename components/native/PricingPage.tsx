import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-copy";
import pricing from "@/content/pricing.json";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";

type Tier = { id?: string; name: string; price?: string; period?: string; items?: string[]; cta?: string; href?: string; recommended?: boolean };

export function PricingPage() {
  const copy = pricing as {
    h1: string;
    heroText?: string;
    sections?: { id: string; title?: string; body?: string; items?: { title?: string; body?: string }[] }[];
    tiers?: Tier[];
    faq?: { question: string; answer: string }[];
  };
  const tiers = copy.tiers ?? [];
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="content" className="price-wrap">
        <h1>{copy.h1}</h1>
        {copy.heroText ? <p>{renderCopy(copy.heroText)}</p> : null}
        {tiers.length ? (
          <div className="price-grid">
            {tiers.map((tier) => (
              <article key={tier.name} className="price-card" data-shipsite-plan={tier.id}>
                {tier.recommended ? <p>Recommended</p> : null}
                <h2>{tier.name}</h2>
                {tier.price ? <p className="amount">{tier.price}</p> : null}
                {tier.period ? <p>{tier.period}</p> : null}
                <ul>
                  {(tier.items ?? []).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                {(siteConfig as SiteConfig).publicSalesAllowed && tier.href && tier.id && tier.id !== "free" ? (
                  <a className="primary" href={`/api/pay/checkout?plan=${tier.id}`} data-shipsite-checkout data-product={tier.id}>
                    {tier.cta || tier.name}
                  </a>
                ) : tier.id && tier.id !== "free" ? (
                  <p className="coming">Coming soon</p>
                ) : (
                  <Link className="primary" href="/#tool">
                    {tier.cta || "Format a reference"}
                  </Link>
                )}
              </article>
            ))}
          </div>
        ) : null}
        {(copy.sections ?? []).map((section) => (
          <section key={section.id} id={section.id}>
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body ? <p>{renderCopy(section.body)}</p> : null}
          </section>
        ))}
        {copy.faq?.map((item) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{renderCopy(item.answer)}</p>
          </details>
        ))}
      </main>
      <SiteFooter />
    </>
  );
}
