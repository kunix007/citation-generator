import { verifyWebhook, WebhookEventType } from "@waffo/pancake-ts";
import { zipSync, strToU8 } from "fflate";
import { PLANS, grantOrderPlan, payClient, payMode, payStatus, plansList, productIds, revokePlan, tierFor, tierLimits } from "./pay.mjs";
import {
  readSession,
  grantedPlan,
  handleAuthConfig,
  handleAuthStart,
  handleAuthCallback,
  handleAuthMe,
  handleAuthLogout,
} from "./auth.mjs";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function id(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return prefix + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function nowIso() {
  return new Date().toISOString();
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

// A browser follows redirects; a script reads them. Auth start and the
// checkout pair answer both: 302 for the visitor, JSON for the probe.
function browserRedirect(location) {
  return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
}

function wantsHtml(request) {
  return (request.headers.get("accept") || "").includes("text/html");
}

function ipOf(request) {
  return request.headers.get("x-shipsite-qa-visit") || request.headers.get("cf-connecting-ip") || "unknown";
}

const RATE = new Map();
function rateLimited(key, max, windowMs) {
  const bucket = Math.floor(Date.now() / windowMs);
  const k = `${bucket}_${key}`;
  const seen = RATE.get(k);
  if (typeof seen === "number") {
    if (seen >= max) return true;
    RATE.set(k, seen + 1);
  } else {
    RATE.set(k, 1);
    if (RATE.size > 5000) {
      for (const mapKey of RATE.keys()) {
        if (Number(mapKey.split("_")[0]) !== bucket) RATE.delete(mapKey);
      }
    }
  }
  return false;
}

// Library data lives only behind a paid plan: the free plan keeps no server
// copy of a visitor's sources at all, so free sessions get plan_required and
// the exact same answer signed in or not. Legacy buyers (pro/studio) keep
// their grants — paidTier only excludes free.
function paidTier(plan) {
  return typeof plan === "string" && plan !== "free" && Boolean(PLANS[plan]);
}

async function planFor(env, userSub) {
  let plan = "free";
  try {
    const grant = await grantedPlan(env, userSub);
    if (grant && typeof grant.plan === "string" && PLANS[grant.plan]) plan = grant.plan;
  } catch {
    // An unreadable grant reads as free: no server library either way.
  }
  return plan;
}

async function requireLibraryAccess(request, env) {
  const session = await readSession(request, env);
  if (!session) return { error: json({ error: "auth_required" }, 401) };
  if (rateLimited(`library_${ipOf(request)}`, 60, 60000)) {
    return { error: json({ error: "rate_limited" }, 429) };
  }
  const plan = await planFor(env, session.userSub);
  if (!paidTier(plan)) return { error: json({ error: "plan_required" }, 403), session, plan };
  return { session, plan };
}

// ---------------------------------------------------------------
// Saved bibliography (Plus entitlement). GET /api/library lists the
// session's entries; POST upserts idempotently on (user_id, client_id);
// DELETE /api/library/{id} removes one. Errors are per the backend
// contract: 401 auth_required, 403 plan_required, 400 invalid_entries,
// 404 not_found.
const CLIENT_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;

function safeParseFields(raw) {
  if (typeof raw !== "string" || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

async function listLibrary(env, userSub) {
  const rows = await env.DB.prepare(
    "SELECT id, client_id, style, source, fields_json, updated_at FROM projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1000",
  )
    .bind(userSub)
    .all();
  return (rows.results || []).map((r) => ({
    id: r.id,
    client_id: r.client_id,
    style: r.style || "",
    source: r.source || "",
    fields: safeParseFields(r.fields_json),
    updated_at: r.updated_at,
  }));
}

async function handleLibraryGet(env, session) {
  if (!env.DB) return json({ error: "store_unavailable" }, 503);
  return json({ entries: await listLibrary(env, session.userSub) });
}

async function handleLibraryPost(request, env, session) {
  if (!env.DB) return json({ error: "store_unavailable" }, 503);
  const body = await readBody(request);
  const entries = Array.isArray(body.entries) ? body.entries : null;
  if (!entries || entries.length === 0 || entries.length > 200) {
    return json({ error: "invalid_entries" }, 400);
  }
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return json({ error: "invalid_entries" }, 400);
    }
    if (typeof entry.client_id !== "string" || !CLIENT_ID_RE.test(entry.client_id)) {
      return json({ error: "invalid_entries" }, 400);
    }
    if (typeof entry.style !== "string" || !entry.style || entry.style.length > 64) {
      return json({ error: "invalid_entries" }, 400);
    }
    if (typeof entry.source !== "string" || entry.source.length > 512) {
      return json({ error: "invalid_entries" }, 400);
    }
    if (!entry.fields || typeof entry.fields !== "object" || Array.isArray(entry.fields)) {
      return json({ error: "invalid_entries" }, 400);
    }
    if (JSON.stringify(entry.fields).length > 8000) return json({ error: "invalid_entries" }, 400);
  }
  const statements = entries.map((entry) =>
    env.DB.prepare(
      "INSERT INTO projects (id, user_id, client_id, style, source, fields_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT (user_id, client_id) DO UPDATE SET style = excluded.style, source = excluded.source, fields_json = excluded.fields_json, updated_at = excluded.updated_at",
    ).bind(id("prj_"), session.userSub, entry.client_id, entry.style, entry.source, JSON.stringify(entry.fields), nowIso()),
  );
  await env.DB.batch(statements);
  return json({ saved: entries.length });
}

async function handleLibraryDelete(request, env, session, entryId) {
  if (!env.DB) return json({ error: "store_unavailable" }, 503);
  if (!CLIENT_ID_RE.test(entryId)) return json({ error: "not_found" }, 404);
  const deleted = await env.DB.prepare("DELETE FROM projects WHERE id = ? AND user_id = ?")
    .bind(entryId, session.userSub)
    .run();
  if (!deleted.meta || !deleted.meta.changes) return json({ error: "not_found" }, 404);
  return json({ ok: true });
}

// ---------------------------------------------------------------
// Exports (Plus entitlement, 30/min). bibtex and latex are plain text
// built from the stored fields; docx is a real OOXML package zipped
// with fflate and returned base64. An unsupported or non-tier format
// is 400 unsupported_format — never a silent fallback.
function fieldAuthors(f) {
  if (Array.isArray(f.authors)) return f.authors.filter((a) => typeof a === "string" && a);
  if (typeof f.author === "string") return f.author.split(/\s*(?:;| and )\s*/).filter(Boolean);
  if (typeof f.authors === "string") {
    return f.authors.split(";").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function bibtexKey(entry, index) {
  const f = entry.fields || {};
  const authors = fieldAuthors(f);
  const surname = ((authors[0] || "").trim().split(/\s+/).pop() || (f.title || "source")).split(/\s+/)[0];
  const year = String(f.year || "nd").replace(/[^0-9a-z]/gi, "").slice(0, 4) || "nd";
  return `${surname.toLowerCase().replace(/[^a-z0-9]/g, "") || "source"}${year}${index + 1}`;
}

function toBibtex(entries) {
  return entries
    .map((entry, i) => {
      const f = entry.fields || {};
      const authors = fieldAuthors(f);
      const type = String(f.type || "").includes("journal")
        ? "article"
        : String(f.type || "").includes("book")
          ? "book"
          : "misc";
      const lines = [`@${type}{${bibtexKey(entry, i)},`];
      if (authors.length) lines.push(`  author = {${authors.join(" and ")}}`);
      if (f.title) lines.push(`  title = {${String(f.title)}}`);
      if (type === "article" && f.container) lines.push(`  journal = {${String(f.container)}}`);
      if (type === "book" && (f.publisher || f.container)) {
        lines.push(`  publisher = {${String(f.publisher || f.container)}}`);
      }
      if (f.year) lines.push(`  year = {${String(f.year)}}`);
      if (f.url) lines.push(`  url = {${String(f.url)}}`);
      if (f.doi) lines.push(`  doi = {${String(f.doi)}}`);
      lines.push("}");
      return lines.join("\n");
    })
    .join("\n\n");
}

function latexEscape(s) {
  return String(s)
    .replace(/[&%$#_{}]/g, (m) => `\\${m}`)
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function toLatex(entries) {
  const items = entries.map((entry, i) => {
    const f = entry.fields || {};
    const authors = fieldAuthors(f);
    const bits = [];
    if (authors.length) bits.push(`${latexEscape(authors.join(", "))}`);
    if (f.year) bits.push(` (${latexEscape(f.year)})`);
    if (f.title) bits.push(` ${latexEscape(f.title)}.`);
    if (f.container) bits.push(` \\emph{${latexEscape(f.container)}}.`);
    if (f.url) bits.push(` \\url{${String(f.url)}}`);
    return `\\bibitem{${bibtexKey(entry, i)}}${bits.join("")}`;
  });
  return `\\begin{thebibliography}{${Math.max(9, entries.length)}}\n${items.join("\n")}\n\\end{thebibliography}\n`;
}

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function docxFor(entries) {
  const para = (text) =>
    `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`;
  const body = [para("References")];
  for (const entry of entries) {
    const f = entry.fields || {};
    const authors = fieldAuthors(f);
    const bits = [];
    if (authors.length) bits.push(authors.join(", "));
    if (f.year) bits.push(`(${f.year})`);
    if (f.title) bits.push(`${f.title}.`);
    if (f.container) bits.push(`${f.container}.`);
    if (f.url) bits.push(f.url);
    body.push(para(bits.join(" ")));
  }
  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;
  const rels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;
  const document =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join("")}</w:body></w:document>`;
  return zipSync({
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(rels),
    "word/document.xml": strToU8(document),
  });
}

function toBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function handleLibraryExport(request, env, session, plan) {
  if (rateLimited(`export_${ipOf(request)}`, 30, 60000)) return json({ error: "rate_limited" }, 429);
  const format = (new URL(request.url).searchParams.get("format") || "").toLowerCase();
  const allowed = (PLANS[plan] && PLANS[plan].exportFormats) || [];
  if (!allowed.includes(format)) return json({ error: "unsupported_format" }, 400);
  if (!env.DB) return json({ error: "store_unavailable" }, 503);
  const entries = await listLibrary(env, session.userSub);
  if (format === "bibtex") {
    return json({ format, content_type: "application/x-bibtex; charset=utf-8", body: toBibtex(entries) });
  }
  if (format === "latex") {
    return json({ format, content_type: "application/x-tex; charset=utf-8", body: toLatex(entries) });
  }
  return json({
    format,
    content_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    body: toBase64(docxFor(entries)),
  });
}

// ---------------------------------------------------------------
// Payment checkout. plan=plus|plus-annual (legacy ids alias in tierFor).
// Signed-out visitors are sent to Google sign-in with ?return= back into
// this exact checkout, then the Worker persists an opaque pending order
// bound to the buyer, project, mode, tier, amount and currency BEFORE the
// redirect, and creates the provider checkout with orderMerchantExternalId
// set to that order id. Errors per contract: 400 unknown_plan,
// 503 payment_not_connected.
async function handlePayCheckout(request, env) {
  const url = new URL(request.url);
  const tier = tierFor(url.searchParams.get("plan") || "");
  if (!tier) return json({ error: "unknown_plan" }, 400);
  if (rateLimited(`checkout_${ipOf(request)}`, 10, 60000)) return json({ error: "rate_limited" }, 429);
  const client = payClient(env);
  if (!client || !env.DB) return json({ error: "payment_not_connected" }, 503);
  const productId = (productIds(env) || {})[tier];
  if (!productId) return json({ error: "payment_not_connected" }, 503);
  const session = await readSession(request, env);
  const origin = url.origin;
  if (!session) {
    const resume = `/api/pay/checkout?plan=${encodeURIComponent(tier)}`;
    return browserRedirect(`${origin}/api/auth/google/start?return=${encodeURIComponent(resume)}`);
  }
  const plan = PLANS[tier];
  const orderId = id("ord_");
  const mode = payMode(env);
  await env.DB.prepare(
    "INSERT INTO orders (id, user_id, plan, status, provider, provider_order_id, amount_usd, currency, mode, created_at, updated_at) VALUES (?, ?, ?, 'pending', 'waffo', '', ?, 'USD', ?, ?, ?)",
  )
    .bind(orderId, session.userSub, tier, plan.priceUsd, mode, nowIso(), nowIso())
    .run();
  let checkoutUrl = "";
  try {
    const created = await client.checkout.authenticated.create({
      productId,
      currency: "USD",
      buyerIdentity: session.userSub,
      buyerEmail: session.userEmail,
      successUrl: `${origin}/api/pay/return?order=${orderId}`,
      orderMerchantExternalId: orderId,
    });
    checkoutUrl = created?.checkoutUrl || created?.url || "";
  } catch {
    checkoutUrl = "";
  }
  if (!checkoutUrl) {
    await env.DB.prepare("UPDATE orders SET status = 'failed', updated_at = ? WHERE id = ? AND status = 'pending'")
      .bind(nowIso(), orderId)
      .run();
    return json({ error: "checkout_failed" }, 502);
  }
  // Reserved funnel event: only the Worker writes checkout_started, and
  // only after the provider checkout actually exists.
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, 'checkout_started', '/checkout/', ?, ?, '')",
    )
      .bind(id("evs_"), JSON.stringify({ plan: tier, amount_usd: plan.priceUsd, test: mode !== "live", order_id: orderId }), nowIso())
      .run();
  } catch {
    // A funnel-write failure must never break the checkout itself.
  }
  return browserRedirect(checkoutUrl);
}

// One grant, once. Both the webhook and the return route settle through
// this atomic pending→granted transition, so a duplicate callback (or a
// webhook racing the return) cannot double-grant. The funnel row is the
// purchase record.
async function writeFunnelEvent(env, order, source) {
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, 'checkout_completed', '/checkout/', ?, ?, '')",
    )
      .bind(
        id("evs_"),
        JSON.stringify({
          plan: order.plan,
          amount_usd: Number(order.amount_usd || 0),
          test: order.mode !== "live",
          order_id: order.id,
          source,
        }),
        nowIso(),
      )
      .run();
  } catch {
    // The funnel row must not break the grant.
  }
}

async function settleOrder(env, ref, source) {
  if (!env.DB || !ref) return { status: "unverifiable" };
  const order = await env.DB.prepare(
    "SELECT id, user_id, plan, status, amount_usd, currency, mode FROM orders WHERE id = ? LIMIT 1",
  )
    .bind(ref)
    .first();
  if (!order) return { status: "unrecognized" };
  if (order.status === "granted") return { status: "granted", already: true, userId: order.user_id, plan: order.plan };
  if (order.status !== "pending") return { status: order.status };
  const result = await grantOrderPlan(env, ref);
  if (result && result.granted && !result.already) await writeFunnelEvent(env, order, source);
  return { status: result && result.granted ? "granted" : "pending_confirmation", already: Boolean(result && result.already), userId: order.user_id, plan: order.plan };
}

const SETTLED_PAYMENT = new Set(["succeeded", "completed", "paid", "settled"]);

// ---------------------------------------------------------------
// Payment webhook (POST /api/pay/webhook). Waffo POSTs signed order
// events here; this is the only writer of the reserved funnel events and
// of grants. An unsigned probe is ignored with { ok, ignored }; a
// signature that does not verify is refused with 400 and stores nothing.
// Events not for our orders are acknowledged without side effects.
async function handlePayWebhook(request, env) {
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return json({ ok: true, ignored: true });
  }
  const signature = request.headers.get("x-waffo-signature") || "";
  if (!signature) return json({ ok: true, ignored: true });
  let event;
  try {
    event = verifyWebhook(raw, signature);
  } catch {
    // Signed, but not by the provider's key (or outside the replay
    // window): refused, never stored.
    return json({ ok: false, error: "invalid_signature" }, 400);
  }
  const mode = event.mode === "prod" ? "live" : "test";
  if (mode !== payMode(env)) return json({ ok: false, error: "wrong_environment" }, 400);
  const data = event.data || {};
  const ref = typeof data.orderMerchantExternalId === "string" ? data.orderMerchantExternalId.trim().slice(0, 128) : "";
  if (!env.DB) return json({ ok: true, stored: false });
  const type = String(event.eventType || "");

  if (type === WebhookEventType.OrderCompleted || type === WebhookEventType.SubscriptionActivated) {
    if (!ref) return json({ ok: true, ignored: true });
    const order = await env.DB.prepare(
      "SELECT id, user_id, plan, status, amount_usd, currency, mode FROM orders WHERE id = ? LIMIT 1",
    )
      .bind(ref)
      .first();
    if (!order) return json({ ok: true, ignored: true });
    const paymentStatus = typeof data.paymentStatus === "string" ? data.paymentStatus.toLowerCase() : "";
    if (paymentStatus && !SETTLED_PAYMENT.has(paymentStatus)) return json({ ok: true, ignored: true });
    // Every binding the order records must match what the provider says:
    // amount within a cent, currency, and the order's own environment.
    const amount = Number(data.chargedAmount ?? data.amount ?? NaN);
    if (Number.isFinite(amount) && Math.abs(amount - Number(order.amount_usd || 0)) > 0.011) {
      return json({ ok: false, error: "amount_mismatch" }, 400);
    }
    const currency = typeof data.currency === "string" ? data.currency.toUpperCase() : "";
    if (currency && currency !== String(order.currency || "USD").toUpperCase()) {
      return json({ ok: false, error: "currency_mismatch" }, 400);
    }
    const periodEndsAt = typeof data.currentPeriodEnd === "string" && data.currentPeriodEnd ? data.currentPeriodEnd : null;
    const settle = await settleOrder(env, ref, "webhook");
    if (settle.status === "granted") return json({ ok: true, stored: true, granted: true, already: settle.already });
    return json({ ok: true, stored: false, status: settle.status });
  }

  if (type === WebhookEventType.SubscriptionCanceled || type === WebhookEventType.RefundSucceeded) {
    if (!ref) return json({ ok: true, ignored: true });
    const order = await env.DB.prepare("SELECT id, user_id, plan, status FROM orders WHERE id = ? LIMIT 1")
      .bind(ref)
      .first();
    if (!order || !order.user_id) return json({ ok: true, ignored: true });
    // A cancel at period end keeps the paid time already bought; an
    // immediate cancel or a refund revokes now.
    const periodEnd = typeof data.currentPeriodEnd === "string" ? Date.parse(data.currentPeriodEnd) : NaN;
    try {
      if (Number.isFinite(periodEnd) && periodEnd > Date.now()) {
        await env.DB.prepare("UPDATE plans SET active_until = ?, updated_at = ? WHERE user_id = ?")
          .bind(new Date(periodEnd).toISOString(), nowIso(), order.user_id)
          .run();
      } else {
        await revokePlan(env, order.user_id);
      }
    } catch {
      // The entitlement edit must not fail the acknowledgement.
    }
    return json({ ok: true, stored: true, revoked: true });
  }

  return json({ ok: true, ignored: true });
}

// ---------------------------------------------------------------
// Payment return (GET /api/pay/return?order=...). The success URL the
// buyer lands on; the query string alone proves nothing, so the exact
// original checkout is retrieved server-side with this environment's
// credentials and matched against the persisted order before anything is
// granted. Pending answers 302 /pricing/?status=pending_confirmation
// (contract sample); an unrecognized ref is 400 checkout_invalid.
async function handlePayReturn(request, env) {
  const url = new URL(request.url);
  const ref = (url.searchParams.get("order") || "").trim();
  const html = wantsHtml(request);
  if (rateLimited(`return_${ipOf(request)}`, 30, 60000)) return json({ error: "rate_limited" }, 429);
  if (!env.DB || !ref || ref.length > 128) {
    return html ? browserRedirect("/pricing/?status=checkout_invalid") : json({ error: "checkout_invalid" }, 400);
  }
  const order = await env.DB.prepare("SELECT id, user_id, plan, status, amount_usd FROM orders WHERE id = ? LIMIT 1")
    .bind(ref)
    .first();
  if (!order) {
    return html ? browserRedirect("/pricing/?status=checkout_invalid") : json({ error: "checkout_invalid" }, 400);
  }
  if (order.status === "granted") {
    return html ? browserRedirect("/checkout/?status=granted") : json({ status: "granted", redirect: "/checkout/?status=granted" });
  }
  const client = payClient(env);
  if (!client) {
    return html
      ? browserRedirect("/pricing/?status=pending_confirmation")
      : json({ status: "pending_confirmation", redirect: "/pricing/?status=pending_confirmation" });
  }
  let settled = false;
  let bindingsOk = false;
  try {
    const result = await client.graphql.query({
      query: `query ($ref: String!) {
        payments(filter: { orderMerchantExternalId: { eq: $ref } }) {
          id orderId status orderMerchantExternalId
          snapshotAmountDetails { currency subtotal taxAmount total }
        }
      }`,
      variables: { ref },
    });
    const payment = ((result && result.data && result.data.payments) || [])[0];
    const status = String((payment && payment.status) || "").toLowerCase();
    settled = SETTLED_PAYMENT.has(status);
    if (settled) {
      const total = Number(payment && payment.snapshotAmountDetails ? payment.snapshotAmountDetails.total : NaN);
      const stored = Number(order.amount_usd || 0);
      bindingsOk = !Number.isFinite(total) || Math.abs(total - stored) <= Math.max(0.011, stored * 0.001);
    }
  } catch {
    settled = false;
  }
  if (settled && bindingsOk) {
    const settle = await settleOrder(env, ref, "return");
    if (settle.status === "granted") {
      return html ? browserRedirect("/checkout/?status=granted") : json({ status: "granted", redirect: "/checkout/?status=granted" });
    }
  }
  if (settled && !bindingsOk) {
    return html ? browserRedirect("/pricing/?status=checkout_invalid") : json({ error: "amount_mismatch" }, 400);
  }
  return html
    ? browserRedirect("/pricing/?status=pending_confirmation")
    : json({ status: "pending_confirmation", redirect: "/pricing/?status=pending_confirmation" });
}

// GET /api/pay/portal — billing management. 401 auth_required signed out,
// 503 when no portal can be provided (the SDK exposes no hosted portal).
async function handlePayPortal(request, env) {
  if (rateLimited(`portal_${ipOf(request)}`, 10, 60000)) return json({ error: "rate_limited" }, 429);
  const session = await readSession(request, env);
  if (!session) return json({ error: "auth_required" }, 401);
  const client = payClient(env);
  if (!client) return json({ error: "payment_not_connected" }, 503);
  return json({ error: "payment_not_connected" }, 503);
}

// Idempotent schema guard: the tables this Worker writes must exist wherever
// it runs, including a freshly created local/preview D1 that no migration has
// touched yet (contact/events answers must never 5xx on their contract
// samples). Mirrors migrations/0001/0003/0004 — keep in sync with them.
let schemaReady = null;
function ensureSchema(env) {
  if (!env.DB) return Promise.resolve();
  if (!schemaReady) {
    schemaReady = (async () => {
      const stmts = [
        "CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, path TEXT, payload TEXT, name TEXT, email TEXT, message TEXT, ip TEXT, created_at TEXT)",
        "CREATE INDEX IF NOT EXISTS idx_contact_rate ON shipsite_contact_messages (ip, created_at)",
        "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, props TEXT NOT NULL DEFAULT '{}', occurred_at TEXT NOT NULL, sid TEXT NOT NULL DEFAULT '')",
        "CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events (occurred_at)",
      ];
      for (const sql of stmts) {
        try {
          await env.DB.prepare(sql).run();
        } catch {
          // One statement failing (e.g. an index that already exists under a
          // different plan) must not skip the others.
        }
      }
      // A contact table created by the older narrow 0001 (id, path, payload,
      // created_at) lacks the columns this handler writes; widen it in place
      // so a real message never lands in the 503 branch. Fresh environments
      // already get the full set from the CREATE above.
      try {
        const info = await env.DB.prepare("PRAGMA table_info(shipssite_contact_messages)").all();
        const have = new Set(((info && info.results) || []).map((c) => c.name));
        for (const col of ["name", "email", "message", "ip"]) {
          if (!have.has(col)) {
            await env.DB.prepare(`ALTER TABLE shipsite_contact_messages ADD COLUMN ${col} TEXT`).run();
          }
        }
      } catch {
        // A widening failure falls through to the INSERT, which reports its
        // own honest error.
      }
    })();
    schemaReady.catch(() => {
      schemaReady = null;
    });
  }
  return schemaReady;
}

// GET /api/pay/plan — probe-safe, no auth required. Anonymous callers get
// the free tier's exact limits; a signed-in caller gets their own tier's.
async function handlePayPlan(request, env) {
  if (rateLimited(`plan_${ipOf(request)}`, 60, 60000)) return json({ error: "rate_limited" }, 429);
  const session = await readSession(request, env);
  const plan = session ? await planFor(env, session.userSub) : "free";
  return json({ project: env.SHIPSITE_PROJECT_ID || "", plan, plans: plansList() });
}

async function handleContact(request, env) {
  const body = await readBody(request);
  const email = String(body.email || "").trim();
  const message = String(body.message || "").trim();
  const name = String(body.name || "").trim().slice(0, 200);
  if (!email || !message) return json({ ok: false, error: "invalid_message" }, 400);
  if (email.length > 200 || message.length > 5000) return json({ ok: false, error: "invalid_message" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "invalid_message" }, 400);
  // Without a database the honest answer is accepted-but-not-stored: the
  // status line says stored:false. A 5xx on the contract sample is the one
  // thing a handler must never answer.
  if (!env.DB) return json({ ok: true, id: "", stored: false });
  await ensureSchema(env);
  // Five messages an hour per address; the sixth within the hour is 429.
  const ip = ipOf(request);
  try {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE ip = ? AND created_at >= ?",
    )
      .bind(ip, new Date(Date.now() - 3600000).toISOString())
      .first();
    if (recent && Number(recent.n) >= 5) return json({ ok: false, error: "rate_limited" }, 429);
  } catch {
    // A rate-check failure must not lose a genuine message.
  }
  const rowId = id("msg_");
  const path = String(body.path || "/contact/").slice(0, 512);
  const payload = JSON.stringify({ name, email, message });
  try {
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, ip, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(rowId, path, payload, ip, nowIso())
      .run();
  } catch {
    return json({ ok: false, error: "store_unavailable" }, 503);
  }
  return json({ ok: true, id: rowId, stored: true });
}

// ---------------------------------------------------------------
// Site measurement (owner-accounts.md "Events"). POST /api/_site/events
// stores one row per event the client helper reports at the moment it
// happens (task_start, task_complete, export, page_view, …). No visitor
// identity: sid exists only in "session" mode and never joins other data.
const RESERVED_EVENT_NAMES = new Set(["checkout_started", "checkout_completed", "purchase", "refund"]);
const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const SID_RE = /^[0-9a-f]{16}$/;
const EVENT_TTL_DAYS = 90;
const EVENT_RATE = new Map();

async function handleEvents(request, env) {
  const body = await readBody(request);
  const name = typeof body.name === "string" ? body.name : "";
  const path = typeof body.path === "string" ? body.path : "";
  if (!EVENT_NAME.test(name)) return json({ ok: false, error: "bad_event" }, 400);
  // The four funnel events are reserved for the payment webhook and
  // checkout grant, which are their only writers (owner-accounts.md
  // "Events"): a client post of these names is refused with 400 and
  // stores nothing, so the payment funnel's numbers stay readable as
  // provider-verified charges.
  if (RESERVED_EVENT_NAMES.has(name)) return json({ ok: false, error: "reserved_event" }, 400);
  if (!path.startsWith("/") || path.length > 512) return json({ ok: false, error: "bad_event" }, 400);
  let props = {};
  if (body.props !== undefined) {
    if (typeof body.props !== "object" || body.props === null || Array.isArray(body.props)) {
      return json({ ok: false, error: "bad_event" }, 400);
    }
    props = body.props;
  }
  const propsJson = JSON.stringify(props);
  if (propsJson.length > 2000) return json({ ok: false, error: "bad_event" }, 400);
  const sid = typeof body.sid === "string" && SID_RE.test(body.sid) ? body.sid : "";

  if (!env.DB) return json({ ok: true, stored: false });

  // Per-visitor rate limit: QA's own visit header when present, else the
  // connecting IP. 120 events in 5 minutes is far above any real visit.
  // In-isolate and best-effort: no extra binding, and a miss never loses an
  // event.
  const visitor = request.headers.get("x-shipsite-qa-visit") || request.headers.get("cf-connecting-ip") || "unknown";
  const bucket = Math.floor(Date.now() / 300000);
  const rateKey = `${bucket}_${visitor}`;
  const seen = EVENT_RATE.get(rateKey);
  if (typeof seen === "number") {
    if (seen >= 120) return json({ ok: false, error: "rate_limited" }, 429);
    EVENT_RATE.set(rateKey, seen + 1);
  } else {
    EVENT_RATE.set(rateKey, 1);
    if (EVENT_RATE.size > 5000) {
      for (const key of EVENT_RATE.keys()) {
        if (Number(key.split("_")[0]) !== bucket) EVENT_RATE.delete(key);
      }
    }
  }

  const rowId = id("evt_");
  try {
    await ensureSchema(env);
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(rowId, name, path, propsJson, new Date().toISOString(), sid)
      .run();
  } catch {
    // A storage hiccup must not fail the visitor's own action.
    return json({ ok: true, id: rowId, stored: false });
  }

  // Occasionally sweep rows past their retention window.
  if (Math.random() < 0.02) {
    try {
      await env.DB.prepare("DELETE FROM shipsite_events WHERE occurred_at < ?")
        .bind(new Date(Date.now() - EVENT_TTL_DAYS * 86400000).toISOString())
        .run();
    } catch {
      // Sweep failure must not fail the event write.
    }
  }
  return json({ ok: true, id: rowId, stored: true });
}

// GET /api/_site/stats: this week's real results, for the pricing page's
// trust line. The count is read straight from the event log — nothing is
// invented when the log is empty or unreadable (results7d: null).
async function handleStats(env) {
  if (!env.DB) return json({ results7d: null });
  try {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'task_complete' AND occurred_at >= ?",
    )
      .bind(new Date(Date.now() - 7 * 86400000).toISOString())
      .first();
    return json({ results7d: row ? Number(row.n) : 0 });
  } catch {
    return json({ results7d: null });
  }
}

// ---------------------------------------------------------------
// Public webpage metadata for the citation tool's URL preset (GET
// /api/cite/webpage?url=...). Reads the page's own <meta> tags into
// citation fields; nothing is stored. Free-first launch: no account
// or plan check sits in front of it. Only public http(s) hosts — the
// lookup must never be pointed at private or local addresses.
// One alternation: a bare regex literal is always truthy, so OR-ing regexes
// here would have kept only the first pattern and let 127.0.0.1-style hosts
// through.
const PRIVATE_HOST =
  /(^|\.)(localhost|local|internal|localdomain)$|^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0$)/;
const ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};
function decodeEntities(s) {
  return s.replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => ENTITIES[m]);
}
function webpageMeta(html, targetUrl) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const byName = (name) => {
    const re = new RegExp(`(?:property|name|itemprop)\\s*=\\s*["']${name}["']`, "i");
    for (const tag of tags) {
      if (!re.test(tag)) continue;
      const m = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (m) return decodeEntities((m[1] || m[2] || "").trim());
    }
    return "";
  };
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title =
    byName("og:title") ||
    byName("twitter:title") ||
    decodeEntities((titleTag ? titleTag[1] : "").trim());
  const authors = [byName("citation_author"), byName("author"), byName("article:author")]
    .map((a) => a.replace(/https?:\/\/\S+/, "").replace(/\s+/g, " ").trim())
    .filter((a) => a && a.length <= 80);
  const published =
    byName("article:published_time") ||
    byName("citation_publication_date") ||
    byName("citation_date") ||
    byName("date") ||
    byName("parsely-pub-date") ||
    "";
  const year = (published.match(/\d{4}/) || [""])[0];
  const siteName = byName("og:site_name") || new URL(targetUrl).hostname.replace(/^www\./, "");
  return { authors: [...new Set(authors)], year, title, siteName, url: targetUrl };
}
async function handleCiteWebpage(request) {
  const raw = new URL(request.url).searchParams.get("url") || "";
  let target;
  try {
    target = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return json({ ok: false, error: "bad_url" }, 400);
  }
  if (!/^https?:$/.test(target.protocol) || target.hostname.includes(":") || PRIVATE_HOST.test(target.hostname)) {
    return json({ ok: false, error: "bad_url" }, 400);
  }
  let res;
  try {
    res = await fetch(target, {
      redirect: "follow",
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; GetCiteReferenceBot/1.0)",
        accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return json({ ok: false, error: "fetch_failed" }, 400);
  }
  if (!res.ok) return json({ ok: false, error: "fetch_failed", status: res.status }, 400);
  const type = res.headers.get("content-type") || "";
  if (!/text\/html|application\/xhtml/i.test(type)) return json({ ok: false, error: "not_html" }, 415);
  const html = (await res.text()).slice(0, 400000);
  return json({ ok: true, work: webpageMeta(html, target.href) });
}

// POST /api/fetch/meta — the assistant behind the tool's field-polish
// action. Account-gated: a browser navigation is sent to sign-in with a 302
// whose return address is this route; a script gets 401 auth_required
// before any key check. With a session but no assistant key on the Worker
// the honest state stays 503 api_key_missing.
async function handleMeta(request, env) {
  const session = await readSession(request, env);
  if (!session) {
    const accept = request.headers.get("accept") || "";
    if (accept.includes("text/html")) {
      const start = `${new URL(request.url).origin}/api/auth/google/start?return=${encodeURIComponent("/api/fetch/meta")}`;
      return new Response(null, { status: 302, headers: { location: start, "cache-control": "no-store" } });
    }
    return json({ error: "auth_required" }, 401);
  }
  return json({ error: "api_key_missing" }, 503);
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/")) return null;

  // Google sign-in surface — backend/auth.mjs owns every answer here.
  if (path === "/api/auth/config" && request.method === "GET") return handleAuthConfig(request, env);
  if (path === "/api/auth/google/start" && request.method === "GET") return handleAuthStart(request, env);
  if (path === "/api/auth/google/callback" && request.method === "GET") return handleAuthCallback(request, env);
  if (path === "/api/auth/me" && request.method === "GET") return handleAuthMe(request, env);
  if (path === "/api/auth/logout" && request.method === "POST") return handleAuthLogout(request, env);

  // Plans and payment — backend/pay.mjs owns tier data and grant state.
  if (path === "/api/pay/plan" && request.method === "GET") return handlePayPlan(request, env);
  if (path === "/api/pay/status" && request.method === "GET") return json(payStatus(env));
  if (path === "/api/pay/checkout" && request.method === "GET") return handlePayCheckout(request, env);
  if (path === "/api/pay/return" && request.method === "GET") return handlePayReturn(request, env);
  if (path === "/api/pay/portal" && request.method === "GET") return handlePayPortal(request, env);
  if (path === "/api/pay/webhook" && request.method === "POST") return handlePayWebhook(request, env);

  // Saved bibliography (Plus entitlement).
  if (path === "/api/library/export" && request.method === "GET") {
    const gate = await requireLibraryAccess(request, env);
    if (gate.error) return gate.error;
    return handleLibraryExport(request, env, gate.session, gate.plan);
  }
  if (path === "/api/library") {
    const gate = await requireLibraryAccess(request, env);
    if (gate.error) return gate.error;
    if (request.method === "GET") return handleLibraryGet(env, gate.session);
    if (request.method === "POST") return handleLibraryPost(request, env, gate.session);
    return json({ error: "method_not_allowed" }, 405);
  }
  if (path.startsWith("/api/library/") && request.method === "DELETE") {
    const gate = await requireLibraryAccess(request, env);
    if (gate.error) return gate.error;
    let entryId = "";
    try {
      entryId = decodeURIComponent(path.slice("/api/library/".length));
    } catch {
      entryId = "";
    }
    return handleLibraryDelete(request, env, gate.session, entryId);
  }

  // Tool lookup, health, measurement, contact.
  if (path === "/api/cite/webpage" && request.method === "GET") return handleCiteWebpage(request);
  if (path === "/api/health" && request.method === "GET") return json({ ok: true });
  if ((path === "/api/contact" || path === "/api/_site/contact") && request.method === "POST") {
    return handleContact(request, env);
  }
  if (path === "/api/_site/events" && request.method === "POST") return handleEvents(request, env);
  if (path === "/api/_site/stats" && request.method === "GET") return handleStats(env);
  if (path === "/api/fetch/meta" && request.method === "POST") return handleMeta(request, env);

  // Legacy surfaces kept for probes: anonymous callers read the same
  // 401 sign_in_required the pinned runtime answered; a signed-in caller
  // gets an honest 501 rather than a fake capability.
  if (path === "/api/export" && request.method === "POST") {
    const session = await readSession(request, env);
    return session ? json({ error: "export_unavailable" }, 501) : json({ error: "sign_in_required" }, 401);
  }
  if (path === "/api/account/delete" && request.method === "POST") {
    const session = await readSession(request, env);
    return session ? json({ error: "account_delete_unavailable" }, 501) : json({ error: "sign_in_required" }, 401);
  }
  return json({ error: "not_found" }, 404);
}
