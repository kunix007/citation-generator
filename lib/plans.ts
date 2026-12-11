import contract from "./plan-contract.json";

/** The site's plan contract, typed. Pages render every price and limit
 * from here (lib/plan-contract.json) and never carry prices as copy. */
export type PlanId = "free" | "pro" | "studio";
export type Plan = {
  id: PlanId;
  name: string;
  priceUsd: number;
  period: string;
  styles: string;
  stylesShort: string;
  listLimit: number;
  urlFetchesPerMonth: number;
  exportsFormats: string;
  exportsPerMonth: number;
  savedProjects: number;
  introUsd?: number;
  introNote?: string;
  annualPriceUsd?: number;
  annualPerMonthUsd?: number;
  annualSavePct?: number;
};

export const PLANS = contract.plans as Record<PlanId, Plan>;

export function planOf(id: string): Plan | undefined {
  return PLANS[id as PlanId];
}

export function usd(amount: number): string {
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: amount % 1 ? 2 : 0 })}`;
}

/** "Free", "$4.99", "$9.99" — the big figure on a plan card. */
export function monthlyPrice(id: PlanId): string {
  const plan = PLANS[id];
  return plan.priceUsd === 0 ? "Free" : usd(plan.priceUsd);
}

export function pricePeriod(id: PlanId): string {
  return PLANS[id].priceUsd === 0 ? "for as long as you use the tool" : "per month";
}

/** "First month $1.99 for new customers" — only where the contract has an intro. */
export function introLine(id: PlanId): string | null {
  const plan = PLANS[id];
  if (!plan.introUsd || !plan.introNote) return null;
  return `First month ${usd(plan.introUsd)} — ${plan.introNote}.`;
}

/** "or $49 a year — $4.08 a month, save 18%" — the annual line under the monthly price. */
export function annualLine(id: PlanId): string | null {
  const plan = PLANS[id];
  if (!plan.annualPriceUsd || !plan.annualPerMonthUsd) return null;
  return `or ${usd(plan.annualPriceUsd)} a year — ${usd(plan.annualPerMonthUsd)} a month, save ${plan.annualSavePct ?? 0}%.`;
}

/** Rows for the limits table, straight from the contract. */
export function limitsRows(): { label: string; free: string; pro: string; studio: string }[] {
  const fmt = (n: number) => n.toLocaleString("en-US");
  const fetches = (n: number) => (n === 0 ? "0" : `${fmt(n)} a month`);
  const exports = (id: PlanId) => {
    const plan = PLANS[id];
    return plan.exportsPerMonth === 0 ? plan.exportsFormats : `${plan.exportsFormats} — ${fmt(plan.exportsPerMonth)} files a month`;
  };
  const lists = (id: PlanId) => {
    const plan = PLANS[id];
    return `${fmt(plan.listLimit)} sources${id === "free" ? ", in this browser" : ""}`;
  };
  return [
    { label: "Citation styles", free: PLANS.free.styles, pro: PLANS.pro.styles, studio: PLANS.studio.styles },
    { label: "Bibliography entries per list", free: lists("free"), pro: lists("pro"), studio: lists("studio") },
    { label: "Exports", free: exports("free"), pro: exports("pro"), studio: exports("studio") },
    { label: "URL fetches", free: fetches(PLANS.free.urlFetchesPerMonth), pro: fetches(PLANS.pro.urlFetchesPerMonth), studio: fetches(PLANS.studio.urlFetchesPerMonth) },
  ];
}
