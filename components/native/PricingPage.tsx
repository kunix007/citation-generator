import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderSection, type PageSection, type SectionTable } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { ResultsCount } from "@/components/site/ResultsCount";
import pricing from "@/content/pricing.json";
import {
  PLANS,
  monthlyPrice,
  pricePeriod,
  introLine,
  annualLine,
  limitsRows,
  type PlanId,
} from "@/lib/plans";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";

type PlanInfo = { title?: string; body?: string };
type PricingSection = {
  id: string;
  title?: string;
  body?: string;
  render?: "plans" | "limits" | "faq" | "text";
  refundNote?: string;
  items?: PlanInfo[];
  table?: SectionTable;
};

const PLAN_ORDER: PlanId[] = ["free", "pro", "studio"];

export function PricingPage() {
  const copy = pricing as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    sections: PricingSection[];
    faq?: { question: string; answer: string }[];
  };

  const plansSection = copy.sections.find((section) => section.render === "plans");
  const planInfo = new Map<string, PlanInfo>();
  (plansSection?.items ?? []).forEach((item) => {
    if (item.title) planInfo.set(item.title.toLowerCase(), item);
  });

  // Free vs Pro, side by side, every figure rendered from the plan contract
  // (lib/plans.ts) — no price is written as copy. Paid plans carry no checkout
  // control: only a Coming soon note, because billing is not connected yet.
  const plans = plansSection ? (
    <section id={plansSection.id} className="page-section">
      {plansSection.title ? <h2>{plansSection.title}</h2> : null}
      {plansSection.body ? <p>{renderCopy(plansSection.body)}</p> : null}
      <ResultsCount />
      <div className="price-grid">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id];
          const info = planInfo.get(plan.name.toLowerCase());
          return (
            <article key={id} className="price-card" data-shipsite-plan={id}>
              {id === "pro" ? <p className="plan-flag">Recommended</p> : null}
              <h3>{plan.name}</h3>
              <p className="amount">{monthlyPrice(id)}</p>
              <p>{pricePeriod(id)}</p>
              {introLine(id) ? <p>{introLine(id)}</p> : null}
              {annualLine(id) ? <p>{annualLine(id)}</p> : null}
              <div>
                {(info?.body ?? "")
                  .split("\n\n")
                  .filter(Boolean)
                  .map((para) => (
                    <p key={para.slice(0, 48)}>{renderCopy(para)}</p>
                  ))}
              </div>
              {id === "free" ? (
                <Link className="primary" href="/#tool">
                  Make a free citation
                </Link>
              ) : (
                <p className="coming">Coming soon</p>
              )}
            </article>
          );
        })}
        </div>
        {/* Charge/cancellation line: once for the whole grid, not per card. */}
        {plansSection?.refundNote ? <p className="refund-note">{plansSection.refundNote}</p> : null}
    </section>
  ) : null;

  const limits = (() => {
    const section = copy.sections.find((s) => s.render === "limits");
    if (!section) return null;
    const pageSection: PageSection = {
      id: section.id,
      title: section.title,
      body: section.body,
      table: {
        head: ["", "Free", "Pro", "Studio"],
        rows: limitsRows().map((row) => [row.label, row.free, row.pro, row.studio]),
      },
    };
    return renderSection(pageSection);
  })();

  const faqSection = copy.sections.find((section) => section.render === "faq");

  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main" className="price-wrap">
        {/* price-head and the .page-section blocks below both sit inside
            price-wrap's 20px inline inset with no extra of their own, so the
            h1 shares their left edge. */}
        <header className="price-head">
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
        </header>
        {copy.sections.map((section) => {
          if (section.render === "plans") return plans;
          if (section.render === "limits") return limits;
          if (section.render === "faq") {
            return (
              <section key={section.id} id={section.id} className="page-section">
                {section.title ? <h2>{section.title}</h2> : null}
                {section.body ? <p>{renderCopy(section.body)}</p> : null}
                <div className="faq">
                  {(copy.faq ?? []).map((item) => (
                    <details key={item.question}>
                      <summary>{item.question}</summary>
                      <p>{renderCopy(item.answer)}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          }
          return renderSection({ id: section.id, title: section.title, body: section.body, items: section.items, table: section.table });
        })}
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
