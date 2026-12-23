// Payments and plan metering for getcite.org (backend-contract.md and the
// pricing contract): Waffo is the only channel; the site sells Plus
// ($3/month) and Plus annual ($29/year). Buyers of the carried build's
// tiers (pro, studio) keep exactly what was granted, so those tiers stay
// defined here but are no longer sold.

import { WaffoPancake } from "@waffo/pancake-ts";

export const PLANS = {
  free: {
    id: "free",
    name: "Free",
    priceUsd: 0,
    period: "none",
    sold: false,
    legacy: false,
    libraryLimit: 0,
    exportFormats: ["bibtex"],
    benefits: [
      "Unlimited citations, entirely in your browser",
      "Copy and BibTeX export",
      "10,000+ CSL styles",
      "Nothing about your sources kept on a server",
    ],
  },
  plus: {
    id: "plus",
    name: "Plus",
    priceUsd: 3,
    period: "month",
    sold: true,
    legacy: false,
    annualOf: null,
    libraryLimit: null,
    exportFormats: ["copy", "bibtex", "ris", "docx", "latex"],
    benefits: [
      "Cloud library that survives browser resets",
      "Sync your bibliography across devices",
      "Word (.docx) and LaTeX export",
      "Copy, BibTeX and RIS export",
      "10,000+ CSL styles",
    ],
  },
  "plus-annual": {
    id: "plus-annual",
    name: "Plus (annual)",
    priceUsd: 29,
    period: "year",
    sold: true,
    legacy: false,
    annualOf: "plus",
    libraryLimit: null,
    exportFormats: ["copy", "bibtex", "ris", "docx", "latex"],
    benefits: [
      "Everything in Plus, one payment a year",
      "Two months free against the monthly price",
      "Cloud library and cross-device sync while subscribed",
      "Word (.docx) and LaTeX export",
    ],
  },
  // Carried tiers an existing buyer may still hold: never sold again,
  // never removed, so their grants keep metering correctly.
  pro: {
    id: "pro",
    name: "Pro",
    priceUsd: 4.99,
    introUsd: 1.99,
    period: "month",
    sold: false,
    legacy: true,
    libraryLimit: 10,
    exportFormats: ["copy", "bibtex", "ris", "docx", "latex"],
    benefits: ["Carried Pro grant: kept until it lapses"],
  },
  "pro-annual": {
    id: "pro-annual",
    name: "Pro yearly",
    priceUsd: 49,
    period: "year",
    sold: false,
    legacy: true,
    libraryLimit: 10,
    exportFormats: ["copy", "bibtex", "ris", "docx", "latex"],
    benefits: ["Carried Pro yearly grant: kept until it lapses"],
  },
  studio: {
    id: "studio",
    name: "Studio",
    priceUsd: 9.99,
    period: "month",
    sold: false,
    legacy: true,
    libraryLimit: 50,
    exportFormats: ["copy", "bibtex", "ris", "docx", "latex"],
    benefits: ["Carried Studio grant: kept until it lapses"],
  },
  "studio-annual": {
    id: "studio-annual",
    name: "Studio yearly",
    priceUsd: 99,
    period: "year",
    sold: false,
    legacy: true,
    libraryLimit: 50,
    exportFormats: ["copy", "bibtex", "ris", "docx", "latex"],
    benefits: ["Carried Studio yearly grant: kept until it lapses"],
  },
};

export const SOLD_TIERS = ["plus", "plus-annual"];

// A stale link (plus_monthly from the carried build) still buys the right
// tier; anything else is an unknown plan.
const PLAN_ALIASES = {
  plus: "plus",
  plus_monthly: "plus",
  "plus-monthly": "plus",
  "plus-annual": "plus-annual",
  plus_annual: "plus-annual",
  plus_yearly: "plus-annual",
  "plus-yearly": "plus-annual",
};

export function tierFor(rawPlan) {
  const key = PLAN_ALIASES[String(rawPlan || "").trim().toLowerCase()];
  if (!key) return null;
  const tier = PLANS[key];
  return tier && tier.sold ? tier : null;
}

// The mode is the environment the Worker runs in, never "which key happens
// to be present": production always charges with the live pair, the preview
// with the test pair. The test pair is never on production.
function keyPairFor(env, mode) {
  return mode === "live"
    ? { merchantId: env.PAYMENT_MERCHANT_ID, privateKey: env.PAYMENT_PRIVATE_KEY }
    : { merchantId: env.PAYMENT_TEST_MERCHANT_ID, privateKey: env.PAYMENT_TEST_PRIVATE_KEY };
}

export function payMode(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") {
    return env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY ? "live" : "none";
  }
  return env.PAYMENT_TEST_MERCHANT_ID && env.PAYMENT_TEST_PRIVATE_KEY ? "test" : "none";
}

export function payClient(env) {
  const mode = payMode(env);
  if (mode === "none") return null;
  const { merchantId, privateKey } = keyPairFor(env, mode);
  try {
    return new WaffoPancake({ merchantId, privateKey, environment: mode === "live" ? "prod" : "test" });
  } catch {
    return null;
  }
}

// The Waffo product ids checkout charges with, per environment (each store
// has its own products). Empty until the products exist.
export function productIds(env) {
  return {
    plus: String(env.WAFFO_PRODUCT_PLUS || ""),
    "plus-annual": String(env.WAFFO_PRODUCT_PLUS_ANNUAL || ""),
  };
}

export function payStatus(env) {
  const mode = payMode(env);
  const products = productIds(env);
  return {
    keysBound: mode !== "none",
    mode: mode === "none" ? "setup" : mode,
    provider: "waffo",
    project: env.SHIPSITE_PROJECT_ID || "",
    storeId: env.WAFFO_STORE_ID || "",
    products: Object.entries(products)
      .filter(([, productId]) => productId)
      .map(([tier, productId]) => ({ tier, productId })),
    publicSalesAllowed: true,
    plans: plansList(),
  };
}

export function plansList() {
  return Object.values(PLANS).map((p) => ({
    id: p.id,
    name: p.name,
    priceUsd: p.priceUsd,
    period: p.period,
    sold: p.sold,
    legacy: p.legacy || false,
    libraryLimit: p.libraryLimit,
    exportFormats: p.exportFormats,
    benefits: p.benefits || [],
  }));
}

// What /api/pay/plan answers for a caller holding tierId: the free sample
// is { plan: "free", library_limit: 0, export_formats: ["bibtex"] }.
export function tierLimits(tierId) {
  const p = PLANS[tierId] || PLANS.free;
  return {
    plan: p.id,
    library_limit: p.libraryLimit,
    export_formats: p.exportFormats,
    period: p.period,
  };
}

function nowIso() {
  return new Date().toISOString();
}

function addPeriod(from, period) {
  const d = new Date(from);
  if (period === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}

// The one grant path, shared by the webhook and the return page. Atomic and
// idempotent: only the first writer flips the order pending -> granted, so
// a webhook retry after a return-time grant (or the reverse) writes nothing
// and a mismatched or refunded order never grants.
export async function grantOrderPlan(env, orderId, periodEndsAt) {
  if (!env.DB) return { granted: false, reason: "no_db" };
  const row = await env.DB.prepare(
    "SELECT id, user_id, plan, status, amount_usd, currency FROM orders WHERE id = ? LIMIT 1",
  )
    .bind(orderId)
    .first();
  if (!row) return { granted: false, reason: "no_order" };
  if (row.status === "granted") return { granted: true, already: true };
  if (row.status !== "pending") return { granted: false, reason: row.status };
  const plan = PLANS[row.plan];
  if (!plan) return { granted: false, reason: "unknown_tier" };
  const activeUntil = periodEndsAt || addPeriod(Date.now(), plan.period);
  const flip = await env.DB.prepare(
    "UPDATE orders SET status = 'granted', updated_at = ? WHERE id = ? AND status = 'pending'",
  )
    .bind(nowIso(), orderId)
    .run();
  if (!flip.meta || !flip.meta.changes) return { granted: false, reason: "already_granted" };
  const { grantPlan } = await import("./auth.mjs");
  await grantPlan(env, row.user_id, row.plan, plan.period, activeUntil);
  return { granted: true, activeUntil };
}

// A refund or cancellation ends the entitlement at once; the order row
// keeps its history.
export async function revokePlan(env, userId) {
  if (!env.DB || !userId) return;
  try {
    await env.DB.prepare("UPDATE plans SET active_until = ?, updated_at = ? WHERE user_id = ?")
      .bind(nowIso(), nowIso(), userId)
      .run();
  } catch {
    // Nothing else depends on the revoke succeeding.
  }
}
