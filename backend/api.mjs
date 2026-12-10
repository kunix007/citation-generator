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
  if (path === "/api/pay/webhook" && request.method === "POST") {
    return json({ ok: true, ignored: true });
  }
  if (path === "/api/pay/checkout" && request.method === "GET") {
    const plan = url.searchParams.get("plan") || "";
    if (!PLANS[plan] || plan === "free") return json({ error: "unknown_plan" }, 400);
    if (!env.PAYMENT_SECRET_KEY) {
      return new Response(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Checkout not connected</title></head><body><main><h1>Checkout is not connected yet</h1><p>Payment keys are not on this site yet, so nothing was charged.</p><p><a href="/pricing/">Back to pricing</a></p></main></body></html>`,
        { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
      );
    }
    return json({ error: "checkout_not_configured" }, 501);
  }
  if (path === "/api/contact" && request.method === "POST") return handleContact(request, env);
  if (path === "/api/fetch/meta" && request.method === "POST") return handleMeta();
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
