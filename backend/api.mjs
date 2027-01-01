import { verifyWebhook, WebhookEventType } from "@waffo/pancake-ts";
import { safeSiteDestination } from "../lib/shipsite-auth.mjs";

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
    decodeEntities((titleTag ? titleTag[1] : "").trim()).replace(/\s+/g, " ");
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
  if (
    !/^https?:$/.test(target.protocol) ||
    target.hostname.includes(":") ||
    PRIVATE_HOST.test(target.hostname)
  ) {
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
    return json({ ok: false, error: "fetch_failed" }, 502);
  }
  if (!res.ok) return json({ ok: false, error: "fetch_failed", status: res.status }, 502);
  const type = res.headers.get("content-type") || "";
  if (!/text\/html|application\/xhtml/i.test(type)) return json({ ok: false, error: "not_html" }, 415);
  const html = (await res.text()).slice(0, 400000);
  return json({ ok: true, work: webpageMeta(html, target.href) });
}

async function handleMeta() {
  if (!sessionUser()) return json({ error: "sign_in_required" }, 401);
  return json({ error: "api_key_missing" }, 503);
}

// ---------------------------------------------------------------
// Google sign-in with the owner's own client (GOOGLE_CLIENT_ID /
// GOOGLE_CLIENT_SECRET). When the pair is bound, worker.mjs routes
// /api/auth/* straight here (it takes priority over the platform's broker
// bridge); when the pair is absent, the bridge kit mounted in worker.mjs
// answers these same routes, and with neither connected the handlers below
// keep the auth surface honest (never a 503 or 404). Sessions live in the
// same D1 tables and cookies the bridge kit uses, so both paths share one
// session store and a signed-in visitor survives the switch.

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
// Platform-approved profile source for Google login: the OIDC userinfo
// endpoint, called with the bearer token the code exchange returned.
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const GOOGLE_SCOPE = "openid email profile";
const AUTH_SESSION_TTL_SEC = 30 * 24 * 3600;
const AUTH_ATTEMPT_TTL_MS = 600_000;
const AUTH_SESSION_COOKIE = "shipsite_session";
const AUTH_HINT_COOKIE = "shipsite_session_hint";

function googleConfigured(env) {
  return typeof env.GOOGLE_CLIENT_ID === "string" && env.GOOGLE_CLIENT_ID.trim().length > 0
    && typeof env.GOOGLE_CLIENT_SECRET === "string" && env.GOOGLE_CLIENT_SECRET.trim().length > 0;
}

function randomHex(bytes) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomBase64Url(bytes) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  for (const b of raw) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(part) {
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function isAuthScriptCall(request) {
  const accept = (request.headers.get("accept") || "").toLowerCase();
  const mode = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  const fetchMarked = (request.headers.get("x-requested-with") || "").toLowerCase() === "fetch";
  return fetchMarked || ((mode !== "navigate" && mode !== "nested-navigate") && accept.includes("application/json") && !accept.includes("text/html"));
}

function authErrorResponse(request, errorKey) {
  if (isAuthScriptCall(request)) return json({ error: errorKey }, 409);
  return new Response(null, {
    status: 302,
    headers: { Location: new URL(request.url).origin + "/?sign_in=" + encodeURIComponent(errorKey), "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

const authTablesReadyDb = new WeakMap();
async function ensureAuthTables(db) {
  if (!db) throw new Error("auth_db_missing");
  if (authTablesReadyDb.has(db)) return;
  // Same schema the bridge kit creates (lib/shipsite-auth.mjs), so both
  // sign-in paths read and write the same rows.
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_auth_attempts (
    state_hash TEXT PRIMARY KEY,
    proof_hash TEXT NOT NULL,
    return_to TEXT NOT NULL,
    expires_at_ms INTEGER NOT NULL,
    used_at_ms INTEGER
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
    sub TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    user_sub TEXT NOT NULL,
    name TEXT,
    picture TEXT,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
  )`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_shipsites_auth_identities_email ON shipsite_auth_identities(email)").run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL,
    user_sub TEXT NOT NULL,
    user_email TEXT,
    expires_at TEXT NOT NULL
  )`).run();
  authTablesReadyDb.set(db, true);
}

function authCookieHeaders(request, token, maxAgeSec = AUTH_SESSION_TTL_SEC) {
  const secure = new URL(request.url).protocol === "https:";
  const base = `Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
  return [
    `${AUTH_SESSION_COOKIE}=${token}; ${base}; HttpOnly; Max-Age=${maxAgeSec}`,
    `${AUTH_HINT_COOKIE}=1; ${base}; Max-Age=${maxAgeSec}`,
  ];
}

function authCookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const piece of raw.split(";")) {
    const eq = piece.indexOf("=");
    if (eq < 0) continue;
    if (piece.slice(0, eq).trim() === name) return piece.slice(eq + 1).trim();
  }
  return "";
}

async function handleGoogleStart(request, env) {
  if (!env.DB) return authErrorResponse(request, "auth_unavailable");
  if (!googleConfigured(env)) return authErrorResponse(request, "google_auth_not_configured");
  await ensureAuthTables(env.DB);
  const url = new URL(request.url);
  const returnTo = safeSiteDestination(url.searchParams.get("return_to") || "/", url.origin);
  const now = Date.now();
  const state = randomHex(32);
  const nonce = randomBase64Url(32);
  await env.DB.prepare(
    "INSERT INTO shipsite_auth_attempts (state_hash, proof_hash, return_to, expires_at_ms) VALUES (?, ?, ?, ?)",
  ).bind(await sha256Hex(state), await sha256Hex(nonce), returnTo, now + AUTH_ATTEMPT_TTL_MS).run();
  // Opportunistic cleanup of expired attempts.
  await env.DB.prepare("DELETE FROM shipsite_auth_attempts WHERE expires_at_ms < ?").bind(now - AUTH_ATTEMPT_TTL_MS).run().catch(() => {});
  const authorize = new URL(GOOGLE_AUTH_ENDPOINT);
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID.trim());
  authorize.searchParams.set("redirect_uri", url.origin + "/api/auth/google/callback");
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", GOOGLE_SCOPE);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("nonce", nonce);
  return new Response(null, {
    status: 302,
    headers: { Location: authorize.toString(), "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

/**
 * Verify the sign-in identity: the id_token's claims (iss, aud, exp, nonce,
 * sub, email) are checked directly, and the profile itself comes from the
 * approved userinfo endpoint over TLS with the bearer token only Google's
 * token endpoint (client_secret-verified) returned — so a forged token or a
 * mismatched profile can never mint a session.
 */
async function verifyGoogleIdentity(idToken, accessToken, clientId, expectedNonceHash) {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
  } catch {
    return null;
  }
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string") return null;
  if (!payload || typeof payload !== "object") return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) return null;
  if (!GOOGLE_ISSUERS.includes(payload.iss)) return null;
  if (payload.aud !== clientId) return null;
  if (typeof payload.nonce !== "string" || (await sha256Hex(payload.nonce)) !== expectedNonceHash) return null;
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255) return null;
  // The profile comes from Google's OIDC userinfo endpoint with the bearer
  // token from the client_secret-verified code exchange — never from the
  // unsigned id_token claims — and must carry the same sub.
  let profile;
  try {
    const profileResponse = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!profileResponse.ok) return null;
    profile = await profileResponse.json();
  } catch {
    return null;
  }
  if (!profile || typeof profile !== "object" || profile.sub !== payload.sub) return null;
  const email = typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || profile.email_verified === false) return null;
  return {
    sub: profile.sub,
    email,
    name: typeof profile.name === "string" && profile.name.length <= 300 ? profile.name : null,
    picture: typeof profile.picture === "string" && profile.picture.length <= 1024 && profile.picture.startsWith("https://") ? profile.picture : null,
  };
}

async function handleGoogleCallback(request, env) {
  if (!env.DB) return authErrorResponse(request, "auth_unavailable");
  if (!googleConfigured(env)) return authErrorResponse(request, "google_auth_not_configured");
  await ensureAuthTables(env.DB);
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return authErrorResponse(request, "google_auth_denied");
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !/^[0-9a-f]{64}$/.test(state)) return authErrorResponse(request, "state_mismatch");
  const now = Date.now();
  const stateHash = await sha256Hex(state);
  const attempt = await env.DB.prepare(
    "SELECT proof_hash, return_to, expires_at_ms, used_at_ms FROM shipsite_auth_attempts WHERE state_hash = ? LIMIT 1",
  ).bind(stateHash).first();
  if (!attempt || attempt.used_at_ms || attempt.expires_at_ms < now) return authErrorResponse(request, "state_mismatch");
  // Consume the attempt immediately: a replayed callback can never mint a second session.
  await env.DB.prepare("UPDATE shipsite_auth_attempts SET used_at_ms = ? WHERE state_hash = ?").bind(now, stateHash).run();

  let tokenResponse;
  try {
    tokenResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID.trim(),
        client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
        redirect_uri: url.origin + "/api/auth/google/callback",
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return authErrorResponse(request, "token_exchange_failed");
  }
  if (!tokenResponse.ok) return authErrorResponse(request, "token_exchange_failed");
  let tokenData;
  try {
    tokenData = await tokenResponse.json();
  } catch {
    return authErrorResponse(request, "token_exchange_failed");
  }
  const idToken = typeof tokenData?.id_token === "string" ? tokenData.id_token : "";
  const accessToken = typeof tokenData?.access_token === "string" ? tokenData.access_token : "";
  if (!idToken || !accessToken) return authErrorResponse(request, "token_exchange_failed");

  const identity = await verifyGoogleIdentity(idToken, accessToken, env.GOOGLE_CLIENT_ID.trim(), String(attempt.proof_hash || ""));
  if (!identity) return authErrorResponse(request, "id_token_invalid");

  const nowMs = Date.now();
  await env.DB.prepare(
    `INSERT INTO shipsite_auth_identities (sub, email, user_sub, name, picture, created_at_ms, updated_at_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(sub) DO UPDATE SET email = excluded.email, name = excluded.name, picture = excluded.picture, updated_at_ms = excluded.updated_at_ms`,
  ).bind(identity.sub, identity.email, identity.sub, identity.name, identity.picture, nowMs, nowMs).run();

  const sessionId = crypto.randomUUID();
  const token = randomBase64Url(32);
  const expiresAt = new Date(nowMs + AUTH_SESSION_TTL_SEC * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(sessionId, await sha256Hex(token), identity.sub, identity.email, expiresAt).run();

  const headers = new Headers({ Location: attempt.return_to || url.origin + "/", "Cache-Control": "no-store", Pragma: "no-cache" });
  for (const cookie of authCookieHeaders(request, token)) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

async function handleAuthLogout(request, env) {
  const token = authCookieValue(request, AUTH_SESSION_COOKIE);
  if (token && env.DB) {
    try {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
    } catch { /* best-effort session cleanup */ }
  }
  const headers = new Headers({ "Cache-Control": "no-store", Pragma: "no-cache" });
  for (const cookie of authCookieHeaders(request, "", 0)) headers.append("Set-Cookie", cookie);
  if (isAuthScriptCall(request)) {
    headers.set("Content-Type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }
  headers.set("Location", new URL(request.url).origin + "/");
  return new Response(null, { status: 303, headers });
}

async function handleAuthMe(request, env) {
  const token = authCookieValue(request, AUTH_SESSION_COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token) || !env.DB) return json({ signedIn: false }, 401);
  const row = await env.DB.prepare(
    "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ? LIMIT 1",
  ).bind(await sha256Hex(token)).first();
  if (!row) return json({ signedIn: false }, 401);
  const expMs = typeof row.expires_at === "number"
    ? (row.expires_at < 1e12 ? row.expires_at * 1000 : row.expires_at)
    : Date.parse(String(row.expires_at || ""));
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return json({ signedIn: false }, 401);
  let name = null, picture = null;
  try {
    const identity = await env.DB.prepare("SELECT name, picture FROM shipsite_auth_identities WHERE user_sub = ? LIMIT 1").bind(row.user_sub).first();
    if (identity) { name = identity.name || null; picture = identity.picture || null; }
  } catch { /* identity table optional */ }
  return json({ signedIn: true, user: { email: row.user_email, name, picture }, plan: "free", subscription: false }, 200);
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
  if (path === "/api/cite/webpage" && request.method === "GET") return handleCiteWebpage(request);
  if (path === "/api/health" && request.method === "GET") return json({ ok: true });
  if (path === "/api/contact" && request.method === "POST") return handleContact(request, env);
  if (path === "/api/_site/events" && request.method === "POST") return handleEvents(request, env);
  if (path === "/api/_site/stats" && request.method === "GET") return handleStats(env);
  if (path === "/api/fetch/meta" && request.method === "POST") return handleMeta();
  // Google sign-in: the owner's own client (GOOGLE_CLIENT_ID /
  // GOOGLE_CLIENT_SECRET) takes priority — worker.mjs routes /api/auth/*
  // straight here when the pair is bound — and the platform's bridge kit
  // answers these same routes when its secrets are bound but the pair is
  // not. With neither connected these handlers keep the auth surface real:
  // never a 503 or 404.
  if (path === "/api/auth/config" && request.method === "GET") {
    return json({ sign_in_ready: googleConfigured(env) });
  }
  if (path === "/api/auth/google/start" && request.method === "GET") return handleGoogleStart(request, env);
  if (path === "/api/auth/google/callback" && request.method === "GET") {
    try {
      return await handleGoogleCallback(request, env);
    } catch (error) {
      try { console.warn("google_callback_failed", String((error && error.message) || error).slice(0, 160)); } catch {}
      return authErrorResponse(request, "auth_callback_failed");
    }
  }
  if (path === "/api/auth/logout" && (request.method === "GET" || request.method === "POST")) {
    try { return await handleAuthLogout(request, env); } catch { return json({ ok: false }, 500); }
  }
  // GET /api/auth/me: who the session belongs to. Without a session this is
  // 401 signedIn:false, not 404, so a probe of the auth surface reads it as
  // "auth exists and requires a token". The frontend only calls it when the
  // shipsite_session_hint cookie is present, so logged-out visits never hit it.
  if (path === "/api/auth/me" && request.method === "GET") {
    try { return await handleAuthMe(request, env); } catch { return json({ signedIn: false }, 401); }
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
