import contractJson from "./plan-contract.json";

/** The site's plan contract, typed. Pages render every price and limit
 * from here (lib/plan-contract.json) and never carry prices as copy.
 * The contract sells Plus: $3/month or $29/year; citing stays free. */
export type PlanId = "free" | "plus" | "plus-annual";

export type Plan = {
  id: PlanId;
  name: string;
  billingPeriod: string;
  priceUsd: number;
  styles: string;
  exportFormats: string;
  cloudProjects: string;
  entitlements: string[];
  checkout: "enabled" | "disabled";
  mostPopular?: boolean;
  annualOf?: PlanId;
  introUsd?: number;
  introNote?: string;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free", name: "Free", billingPeriod: "none", priceUsd: 0,
    styles: "All 7 core styles",
    exportFormats: "Copy, BibTeX",
    cloudProjects: "In this browser only",
    entitlements: [
      "All 7 styles: APA 7, MLA 9, Chicago, Harvard, IEEE, AMA, ACS",
      "Cite by DOI, ISBN, URL or title — no sign-up, no quota",
      "Every field shown and checked, missing fields flagged",
      "Copy citation and BibTeX export",
    ],
    checkout: "disabled",
  },
  plus: {
    id: "plus", name: "Plus", billingPeriod: "month", priceUsd: 3,
    styles: "10,000+ CSL styles",
    exportFormats: "Copy, BibTeX, RIS, Word (.docx), LaTeX",
    cloudProjects: "In your account, syncs across devices",
    entitlements: [
      "Your bibliography saved to your account — nothing expires, syncs across devices",
      "Export to Word (.docx) and LaTeX, alongside BibTeX and RIS",
      "10,000+ citation styles (CSL)",
      "Everything in Free, still no quota",
    ],
    checkout: "enabled",
    mostPopular: true,
  },
  "plus-annual": {
    id: "plus-annual", name: "Plus", billingPeriod: "year", priceUsd: 29, annualOf: "plus",
    styles: "10,000+ CSL styles",
    exportFormats: "Copy, BibTeX, RIS, Word (.docx), LaTeX",
    cloudProjects: "In your account, syncs across devices",
    entitlements: [
      "Your bibliography saved to your account — nothing expires, syncs across devices",
      "Export to Word (.docx) and LaTeX, alongside BibTeX and RIS",
      "10,000+ citation styles (CSL)",
      "Everything in Free, still no quota",
    ],
    checkout: "enabled",
  },
};

// Kept for code that walks the contract JSON directly.
export const CONTRACT = contractJson;

export const PAID_PLAN_IDS: PlanId[] = ["plus", "plus-annual"];

/** The entry offer: the cheapest paid way the contract sells. */
export function entryOfferPlanId(): PlanId {
  return "plus";
}

export function planOf2(id: string): Plan | undefined {
  return PLANS[id as PlanId];
}

export function usd(amount: number): string {
  return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: amount % 1 ? 2 : 0 });
}

/** "Free", "$3", "$29" — the big figure on a plan card. */
export function monthlyPrice(id: PlanId): string {
  const plan = PLANS[id];
  return plan.priceUsd === 0 ? "Free" : usd(plan.priceUsd);
}

export function pricePeriod(id: PlanId): string {
  const period = PLANS[id].billingPeriod;
  return period === "month" ? "per month" : period === "year" ? "per year" : "for as long as you use the tool";
}

/** No intro offer exists in the contract: this stays null everywhere. */
export function introLine(_id: PlanId): string | null {
  return null;
}

export function annualPriceUsd(): number {
  return PLANS["plus-annual"].priceUsd;
}

/** "$2.42" — the yearly plan's monthly equivalent. */
export function annualPerMonthUsd(): string {
  return usd(Math.round((PLANS["plus-annual"].priceUsd / 12) * 100) / 100);
}

export function annualSavePct(): number {
  const monthly = PLANS.plus.priceUsd * 12;
  const yearly = PLANS["plus-annual"].priceUsd;
  return Math.round(((monthly - yearly) / monthly) * 100);
}

/** "or $29 a year — $2.42 a month, save 19%." */
export function annualLine(): string {
  return "or " + usd(PLANS["plus-annual"].priceUsd) + " a year — " + annualPerMonthUsd() + " a month, save " + annualSavePct() + "%.";
}

export type LimitRow = { label: string; free: string; plus: string; plusAnnual: string };

/** Rows for the limits table, straight from the contract. */
export function limitsRows(): LimitRow[] {
  return [
    { label: "Citation styles", free: PLANS.free.styles, plus: PLANS.plus.styles, plusAnnual: PLANS["plus-annual"].styles },
    { label: "Saved bibliography", free: "This browser only — clears when you clear it", plus: "In your account, syncs across devices", plusAnnual: "In your account, syncs across devices" },
    { label: "Exports", free: "Copy and BibTeX", plus: "Copy, BibTeX, RIS, Word (.docx), LaTeX", plusAnnual: "Copy, BibTeX, RIS, Word (.docx), LaTeX" },
    { label: "Runs per month", free: "No quota", plus: "No quota", plusAnnual: "No quota" },
  ];
}
