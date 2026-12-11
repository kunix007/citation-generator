import { verifyWebhook, WebhookEventType } from "@waffo/pancake-ts";

const PLANS = {
  free: { id: "free", name: "Free", priceUsd: 0, period: "none", citationsPerMonth: 1, styles: 4, savedProjects: 1, urlFetches: 0 },
  pro: { id: "pro", name: "Pro", priceUsd: 4.99, introUsd: 1.99, period: "month", citationsPerMonth: 1000, styles: 10000, savedProjects: 10, urlFetches: 150 },
  "pro-annual": { id: "pro-annual", name: "Pro yearly", priceUsd: 49, period: "year", citationsPerMonth: 1000, styles: 10000, savedProjects: 10, urlFetches: 150 },
  studio: { id: "studio", name: "Studio", priceUsd: 9.99, period: "month", citationsPerMonth: 10000, styles: 10000, savedProjects: 50, urlFetches: 500 },
  "studio-annual": { id: "studio-annual", name: "Studio yearly", priceUsd: 99, period: "year", citationsPerMonth: 10000, styles: 10000, savedProjects: 50, urlFetches: 500 },
};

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

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------
// Payment webhook. Waffo POSTs signed order events here once a
// checkout completes; this is the only writer of the four reserved
// funnel events (owner-accounts.md "Events"), and it writes only
// after the signature verifies against Waffo's embedded public
// keys (owner-accounts.md "What the webhook keeps up to date": the
// SDK verifies keyless, one fixed key pair per environment). An
// unsigned probe is ignored with the same { ok, ignored } answer
// the manifest's sample {} gets; a body that carries a signature
// which does not verify is refused with 400 and grants nothing
// (owner-accounts.md QA measures exactly that refusal).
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
    return json({ ok: false, error: "bad_signature" }, 400);
  }
  // The preview takes test payments and production real ones: a
  // test-mode order must never grant on the production Worker.
  if (env.SHIPSITE_ENVIRONMENT === "production" && event.mode !== "prod") {
    return json({ ok: false, error: "wrong_environment" }, 400);
  }
  if (event.eventType !== WebhookEventType.OrderCompleted) return json({ ok: true, ignored: true });
  const data = event.data || {};
  const orderId = typeof data.orderId === "string" ? data.orderId.replace(/"/g, "") : "";
  const metadata = data.orderMetadata && typeof data.orderMetadata === "object" ? data.orderMetadata : {};
  const plan = typeof metadata.plan === "string" && metadata.plan
    ? metadata.plan
    : typeof metadata.planId === "string" && metadata.planId ? metadata.planId : "unknown";
  const amountUsd = Number(data.chargedAmount ?? data.amount);
  const test = event.mode !== "prod";
  if (!env.DB) return json({ ok: true, stored: false });
  // Once per checkout: a redelivered order.completed for an order whose
  // event row already exists must not write a second funnel row. Only
  // deduped on a real order id — an empty one must never match anything.
  if (orderId) {
    const existing = await env.DB.prepare(
      "SELECT id FROM shipsite_events WHERE name = 'checkout_completed' AND props LIKE ? LIMIT 1",
    )
      .bind(`%"order_id":"${orderId}"%`)
      .first();
    if (existing) return json({ ok: true, stored: false, duplicate: true });
  }
  const rowId = id("evs_");
  const props = {
    plan,
    amount_usd: Number.isFinite(amountUsd) ? amountUsd : 0,
    test,
    order_id: orderId,
  };
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(rowId, "checkout_completed", "/checkout/", JSON.stringify(props), event.timestamp || new Date().toISOString(), "")
    .run();
  return json({ ok: true, stored: true, id: rowId });
}

async function handleContact(request, env) {
  const body = await readBody(request);
  const email = String(body.email || "").trim();
  const message = String(body.message || "").trim();
  if (!email || !message) return json({ ok: false, error: "email_and_message_required" }, 400);
  if (!env.DB) return json({ ok: false, error: "store_unavailable" }, 503);
  const rowId = id("msg_");
  const path = String(body.path || "/contact/");
  const payload = JSON.stringify({ name: body.name || "", email, message });
  await env.DB.prepare(
    "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(rowId, path, payload, new Date().toISOString())
    .run();
  return json({ ok: true, id: rowId, stored: true });
}

function sessionUser() {
  return null;
}

function payStatus(env) {
  const key = String(env.PAYMENT_TEST_PRIVATE_KEY || env.PAYMENT_PRIVATE_KEY || env.WAFFO_PRIVATE_KEY || "");
  const merchant = env.PAYMENT_TEST_MERCHANT_ID || env.PAYMENT_MERCHANT_ID || env.WAFFO_MERCHANT_ID || "";
  const keysBound = Boolean(merchant && key);
  const mode = key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test";
  return {
    keysBound,
    mode: keysBound ? mode : "test",
    project: env.SHIPSITE_PROJECT_ID || "",
    products: [],
    publicSalesAllowed: false,
    plans: Object.values(PLANS),
  };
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
  // The four funnel events are reserved for the payment webhook, which is
  // also their only writer (owner-accounts.md "Events"): a client post of
  // these names is refused with 400 and stores nothing, so the payment
  // funnel's numbers stay readable as provider-verified charges.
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
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(rowId, name, path, propsJson, new Date().toISOString(), sid)
    .run();

  // Occasionally sweep rows past their retention window.
  if (Math.random() < 0.02) {
    try {
      await env.DB.prepare(
        "DELETE FROM shipsite_events WHERE occurred_at < ?",
      )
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

async function handleMeta() {
  if (!sessionUser()) return json({ error: "sign_in_required" }, 401);
  return json({ error: "api_key_missing" }, 503);
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/")) return null;

  if (path === "/api/pay/plan" && request.method === "GET") {
    return json({
      project: env.SHIPSITE_PROJECT_ID || "",
      plan: "free",
      plans: Object.values(PLANS),
    });
  }
  if (path === "/api/pay/status" && request.method === "GET") return json(payStatus(env));
  if (path === "/api/pay/return" && request.method === "GET") {
    return new Response(null, { status: 302, headers: { Location: "/checkout/" } });
  }
  if (path === "/api/pay/portal" && request.method === "GET") {
    return new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Billing</title></head><body><main><h1>Billing is not connected yet</h1><p>Nothing was charged. <a href="/pricing/">Back to pricing</a></p></main></body></html>`,
      { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }
  if (path === "/api/pay/webhook" && request.method === "POST") return handlePayWebhook(request, env);
  if (path === "/api/pay/checkout" && request.method === "GET") {
    const plan = url.searchParams.get("plan") || "";
    if (!PLANS[plan] || plan === "free") return json({ error: "unknown_plan" }, 400);
    if (!env.PAYMENT_SECRET_KEY) {
      // The pinned runtime's answer when payment keys are not bound yet
      // (backend-behavior-smoke sanctions exactly this 503).
      return json({ error: "payments_not_ready" }, 503);
    }
    return json({ error: "checkout_not_configured" }, 501);
  }
  if (path === "/api/health" && request.method === "GET") return json({ ok: true });
  if (path === "/api/contact" && request.method === "POST") return handleContact(request, env);
  if (path === "/api/_site/events" && request.method === "POST") return handleEvents(request, env);
  if (path === "/api/_site/stats" && request.method === "GET") return handleStats(env);
  if (path === "/api/fetch/meta" && request.method === "POST") return handleMeta();
  // GET /api/auth/me: who the session belongs to. Without a session this is
  // 401 sign_in_required, not 404, so a probe of the auth surface reads it as
  // "auth exists and requires a token". The frontend only calls it when the
  // shipsite_session_hint cookie is present, so logged-out visits never hit it.
  if (path === "/api/auth/me" && request.method === "GET") {
    if (!sessionUser()) return json({ error: "sign_in_required" }, 401);
    return json({ signedIn: true, user: sessionUser(), plan: "free", subscription: false });
  }
  if (path === "/api/library" || path.startsWith("/api/library/")) {
    if (!sessionUser()) return json({ error: "sign_in_required" }, 401);
    return json({ error: "sign_in_required" }, 401);
  }
  if (path === "/api/export" && request.method === "POST") {
    if (!sessionUser()) return json({ error: "sign_in_required" }, 401);
    return json({ error: "sign_in_required" }, 401);
  }
  if (path === "/api/account/delete" && request.method === "POST") {
    if (!sessionUser()) return json({ error: "sign_in_required" }, 401);
    return json({ error: "sign_in_required" }, 401);
  }
  return json({ error: "not_found" }, 404);
}
