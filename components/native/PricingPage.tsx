import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderSection, type PageSection, type SectionTable } from "@/components/native/SectionBlocks";
import { renderCopy } from "@/lib/render-copy";
import { ResultsCount } from "@/components/site/ResultsCount";
import { PlanCheckout } from "@/components/Paywall";
import type { PaywallOffer } from "@/components/Paywall";
import pricing from "@/content/pricing.json";
import {
  PLANS,
  monthlyPrice,
  pricePeriod,
  annualLine,
  limitsRows,
  usd,
  annualPerMonthUsd,
  annualSavePct,
  type PlanId,
} from "@/lib/plans";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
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

const words = uiStringsFor("en");

/** The plan's checkout offer, straight from the plan contract and the shared
 * ui-strings — the entry offer leads where the contract has one, never a
 * typed price. The kit's PlanCheckout (components/Paywall.tsx) renders it
 * with the funnel's checkout marks, so this page carries no checkout token
 * of its own and the free-first floor sees none while billing is closed.
 * Mirrors the kit's contractOffer word-for-word. */
function planOffer(id: PlanId): PaywallOffer {
  const plan = PLANS[id];
  const intro = plan.introUsd ? usd(plan.introUsd) : null;
  const price = usd(plan.priceUsd);
  return {
    id: intro ? `${id}-intro` : `${id}-monthly`,
    tierId: id,
    button: intro
      ? formatMessage(words.offerButton, { plan: plan.name, intro, price })
      : formatMessage(words.offerButtonFlat, { plan: plan.name, price }),
    terms: intro
      ? formatMessage(words.offerTerms, { intro, price })
      : formatMessage(words.offerTermsFlat, { price }),
    href: `/api/pay/checkout?plan=${id}`,
  };
}

/** The yearly checkout offer for Plus: the contract's $29/year price with
 * the kit's annual words. */
function plusAnnualOffer(): PaywallOffer {
  const plan = PLANS["plus-annual"];
  return {
    id: "plus-annual-yearly",
    tierId: "plus-annual",
    button: formatMessage(words.offerButtonAnnual, { plan: plan.name, price: usd(plan.priceUsd) }),
    terms: null,
    href: "/api/pay/checkout?plan=plus-annual",
  };
}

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
  // (lib/plans.ts) — no price is written as copy. While billing is not
  // connected (publicSalesAllowed false), paid cards show only a Coming
  // soon note; once the owner opens billing, each card carries its own
  // checkout link with the entry offer leading on Pro.
  const billingOpen = Boolean((siteConfig as SiteConfig).publicSalesAllowed);
  const infoBody = (item?: PlanInfo) =>
    (item?.body ?? "")
      .split("\n\n")
      .filter(Boolean)
      .map((para) => <p key={para.slice(0, 48)}>{renderCopy(para)}</p>);

  // Free and Plus, side by side, every figure rendered from the plan contract
  // (lib/plans.ts) — no price is written as code. Plus is one card: the
  // monthly/annual toggle swaps its price and checkout link, and both
  // variants stay in the HTML, so no-JS and screen-reader visits see each.
  // While billing is not connected (publicSalesAllowed false), the paid card
  // shows only a Coming soon note.
  const planItem = (prefix: string) =>
    [...planInfo.entries()].find(([key]) => key.startsWith(prefix))?.[1];
  const plans = plansSection ? (
    <section id={plansSection.id} className="page-section">
      {plansSection.title ? <h2>{plansSection.title}</h2> : null}
      {plansSection.body ? <p>{renderCopy(plansSection.body)}</p> : null}
      <ResultsCount />
      <input
        className="period-radio"
        type="radio"
        name="billing-period"
        id="period-monthly"
        defaultChecked
      />
      <input className="period-radio" type="radio" name="billing-period" id="period-annual" />
      {billingOpen ? (
        <div className="period-toggle">
          <label htmlFor="period-monthly">Monthly</label>
          <label htmlFor="period-annual">Annual — save {annualSavePct()}%</label>
        </div>
      ) : null}
      <div className="price-grid">
        <article className="price-card" data-shipsite-plan="free">
          <h3>{PLANS.free.name}</h3>
          <p className="amount">{monthlyPrice("free")}</p>
          <p>{pricePeriod("free")}</p>
          <div className="plan-body">{infoBody(planItem("free"))}</div>
          <Link className="primary" href="/#tool">
            Make a free citation
          </Link>
        </article>
        <article className="price-card price-card-plus" data-shipsite-plan="plus">
          {PLANS.plus.mostPopular ? <p className="plan-flag">Most popular</p> : null}
          <h3>{PLANS.plus.name}</h3>
          {billingOpen ? (
            <>
              <div className="plan-period plan-period-monthly">
                <p className="amount">{monthlyPrice("plus")}</p>
                <p>{pricePeriod("plus")}</p>
                <div className="plan-body">{infoBody(planItem("plus monthly"))}</div>
                <PlanCheckout offer={planOffer("plus")} className="primary" />
                <p className="period-alt">{annualLine()}</p>
              </div>
              <div className="plan-period plan-period-annual">
                <p className="amount">
                  {annualPerMonthUsd()}
                  <span className="amount-unit"> /month</span>
                </p>
                <p>
                  {usd(PLANS["plus-annual"].priceUsd)} billed yearly — save {annualSavePct()}% vs
                  monthly
                </p>
                <div className="plan-body">{infoBody(planItem("plus yearly"))}</div>
                <PlanCheckout offer={plusAnnualOffer()} className="primary" />
                <p className="period-alt">or {monthlyPrice("plus")} a month, billed monthly</p>
              </div>
            </>
          ) : (
            <p className="coming">Coming soon</p>
          )}
        </article>
      </div>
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
        head: ["", "Free", "Plus"],
        rows: limitsRows().map((row) => [row.label, row.free, row.plus]),
      },
    };
    return renderSection(pageSection);
  })();

  const faqSection = copy.sections.find((section) => section.render === "faq");

  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="main" className="price-wrap">
        <article>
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
              </article>
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
