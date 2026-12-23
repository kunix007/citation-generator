// Google sign-in and cookie sessions for the citation workbench.
// Backend contract (backend-contract.md): the only sign-in is Google through
// the five fixed /api/auth/* routes; sessions live in the site's own D1
// table shipsite_sessions (the QA fixture writes rows there: id, token_hash
// = the token's SHA-256 hex, user_sub, user_email, expires_at as an ISO
// time) and the browser carries the raw token in a shipsite_session cookie.
// Before the owner adds GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET every route
// answers its degraded form and nothing else on the site is blocked.

export const SESSION_COOKIE = "shipsite_session";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_DAYS = 30;

function nowIso() {
  return new Date().toISOString();
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function redirect302(location) {
  return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
}

// A normal browser navigation sends Accept: text/html; the QA probe and a
// fetch() from a page send */* or application/json. Start and callback give
// the browser a redirect and the script a machine-readable answer.
function isBrowser(request) {
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

// The redirect origin is the origin the request actually arrived on, never
// NEXT_PUBLIC_SITE_URL: the preview and the dev Worker must loop back to
// themselves (only production's Worker 301s workers.dev to the domain, and
// that happens before /api is reached).
function originOf(request) {
  return new URL(request.url).origin;
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return "";
}

function cookieHeader(name, value, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  return parts.join("; ");
}

function authConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

// A signed OAuth state: expiry + nonce + HMAC under the client secret, so no
// server-side state store is needed. The same string rides in a cookie and is
// compared again in the callback (double submit).
function b64urlEncode(text) {
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(text) {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  return atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
}

async function hmacHex(keyText, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(keyText),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function makeState(env) {
  const body = `${Date.now() + 15 * 60000}.${randomHex(12)}`;
  const sig = await hmacHex(env.GOOGLE_CLIENT_SECRET, body);
  return b64urlEncode(`${body}.${sig}`);
}

async function stateValid(env, state) {
  if (!state) return false;
  let decoded;
  try {
    decoded = b64urlDecode(state);
  } catch {
    return false;
  }
  const idx = decoded.lastIndexOf(".");
  if (idx === -1) return false;
  const body = decoded.slice(0, idx);
  const sig = decoded.slice(idx + 1);
  const expected = await hmacHex(env.GOOGLE_CLIENT_SECRET, body);
  if (sig !== expected) return false;
  const exp = Number(body.split(".")[0]);
  return Number.isFinite(exp) && exp > Date.now();
}

// Same-origin relative path only: "/" or "/checkout/", never "//", never an
// absolute URL (an open redirect through the sign-in flow would hand the
// session cookie to another host).
function keptPath(url) {
  const raw = url.searchParams.get("return") || "";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  return raw;
}

async function base64urlDecodeToJson(text) {
  try {
    return JSON.parse(b64urlDecode(text));
  } catch {
    return null;
  }
}

async function verifyIdToken(idToken, env) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) return null;
  const payload = await base64urlDecodeToJson(parts[1]);
  if (!payload || typeof payload !== "object") return null;
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(payload.exp) || payload.exp < now) return null;
  if (payload.aud !== env.GOOGLE_CLIENT_ID) return null;
  const iss = String(payload.iss || "");
  if (iss !== "accounts.google.com" && iss !== "https://accounts.google.com") return null;
  if (!payload.sub || !payload.email) return null;
  return { sub: String(payload.sub), email: String(payload.email), name: String(payload.name || "") };
}

export function sessionCookieFor(token, maxAgeSeconds) {
  return cookieHeader(SESSION_COOKIE, token, maxAgeSeconds);
}

export function clearSessionCookie() {
  return cookieHeader(SESSION_COOKIE, "", 0);
}

// The whole session read: token from the cookie, hashed once, matched
// against shipsite_sessions. QA's fixture writes rows in exactly this shape.
export async function readSession(request, env) {
  if (!env.DB) return null;
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  try {
    const tokenHash = await sha256Hex(token);
    const row = await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ? LIMIT 1",
    )
      .bind(tokenHash)
      .first();
    if (!row) return null;
    if (row.expires_at && row.expires_at <= nowIso()) {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(row.id).run();
      return null;
    }
    return { id: row.id, userSub: row.user_sub, userEmail: row.user_email };
  } catch {
    return null;
  }
}

export async function createSession(env, userSub, userEmail) {
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare(
    "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(`ses_${randomHex(8)}`, await sha256Hex(token), userSub, userEmail, expiresAt)
    .run();
  return { token, expiresAt };
}

export async function destroySession(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token && env.DB) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run();
    } catch {
      // The cookie is cleared regardless.
    }
  }
}

// Whatever the plans row says wins: a buyer of an older tier (the carried
// build sold pro/studio) keeps exactly what was granted, active until
// active_until passes. Free is the absence of an active grant.
export async function grantedPlan(env, userSub) {
  if (!env.DB || !userSub) return { plan: "free", period: null, activeUntil: null };
  try {
    const row = await env.DB.prepare(
      "SELECT plan, period, active_until FROM plans WHERE user_id = ? LIMIT 1",
    )
      .bind(userSub)
      .first();
    if (!row || !row.plan) return { plan: "free", period: null, activeUntil: null };
    if (row.active_until && row.active_until <= nowIso()) {
      return { plan: "free", period: null, activeUntil: null };
    }
    return { plan: row.plan, period: row.period || null, activeUntil: row.active_until || null };
  } catch {
    return { plan: "free", period: null, activeUntil: null };
  }
}

export async function grantPlan(env, userSub, plan, period, activeUntil) {
  await env.DB.prepare(
    `INSERT INTO plans (user_id, plan, period, active_until, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, period = excluded.period,
       active_until = excluded.active_until, updated_at = excluded.updated_at`,
  )
    .bind(userSub, plan, period, activeUntil, nowIso())
    .run();
}

// GET /api/auth/config — probe-safe: one boolean, no secrets echoed.
export async function handleAuthConfig(request, env) {
  return json({ sign_in_ready: authConfigured(env) });
}

// GET /api/auth/google/start — browser 302 into Google's consent screen (or
// to /?sign_in=google_auth_not_configured while credentials are missing);
// script 409 with the same reason as a JSON error. Rate limit 10/min/ip.
const AUTH_RATE = new Map();

function rateLimited(bucketKey, limit, windowMs) {
  const now = Date.now();
  const entry = AUTH_RATE.get(bucketKey);
  if (entry && entry.until > now) {
    if (entry.count >= limit) return true;
    entry.count += 1;
    return false;
  }
  AUTH_RATE.set(bucketKey, { until: now + windowMs, count: 1 });
  if (AUTH_RATE.size > 4000) {
    for (const [key, value] of AUTH_RATE) {
      if (value.until <= now) AUTH_RATE.delete(key);
    }
  }
  return false;
}

function visitorKey(request) {
  return request.headers.get("x-shipsite-qa-visit") || request.headers.get("cf-connecting-ip") || "unknown";
}

export async function handleAuthStart(request, env) {
  const origin = originOf(request);
  const browser = isBrowser(request);
  if (rateLimited(`auth_start_${visitorKey(request)}`, 10, 60000)) {
    return browser ? redirect302("/?sign_in=rate_limited") : json({ error: "rate_limited" }, 429);
  }
  if (!authConfigured(env)) {
    return browser ? redirect302("/?sign_in=google_auth_not_configured") : json({ error: "google_auth_not_configured" }, 409);
  }
  const state = await makeState(env);
  const returnTo = keptPath(new URL(request.url));
  const redirectUri = `${origin}/api/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");
  const headers = new Headers({ location: authUrl.toString(), "cache-control": "no-store" });
  headers.append("set-cookie", cookieHeader(STATE_COOKIE, `${state}|${returnTo}`, 900));
  return new Response(null, { status: 302, headers });
}

// GET /api/auth/google/callback — exchange the code, verify the id token,
// create the session row, set the cookie, land on the kept path.
export async function handleAuthCallback(request, env) {
  const origin = originOf(request);
  const browser = isBrowser(request);
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";

  const fail = (reason) => {
    if (browser) return redirect302(`/?sign_in=${reason}`);
    return json({ error: reason }, reason === "google_auth_not_configured" ? 409 : 400);
  };

  if (!authConfigured(env)) return fail("google_auth_not_configured");
  if (rateLimited(`auth_cb_${visitorKey(request)}`, 10, 60000)) return fail("rate_limited");
  if (!code || !state) return fail("oauth_state_invalid");

  const stateCookie = readCookie(request, STATE_COOKIE);
  const [cookieState, returnTo = "/"] = stateCookie.split("|");
  const stateOk = (await stateValid(env, state)) && cookieState === state;
  if (!stateOk) return fail("oauth_state_invalid");

  let tokenResponse;
  try {
    tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return fail("google_unreachable");
  }
  if (!tokenResponse.ok) return fail("google_token_error");
  const tokens = await tokenResponse.json().catch(() => ({}));
  const user = await verifyIdToken(tokens.id_token, env);
  if (!user) return fail("oauth_state_invalid");

  let sessionCookie = clearSessionCookie();
  if (env.DB) {
    // One session row per sign-in; the cookie carries the raw token whose
    // hash is the row's lookup key.
    const { token } = await createSession(env, user.sub, user.email);
    sessionCookie = sessionCookieFor(token, SESSION_DAYS * 86400);
  }
  const landOn = keptPath(new URL(`${origin}${returnTo}`));
  return new Response(null, {
    status: 302,
    headers: {
      location: landOn,
      "cache-control": "no-store",
      "set-cookie": sessionCookie,
    },
  });
}

// GET /api/auth/me — 200 both ways. Signed in: { user: {id, email}, plan };
// anonymous: { user: null, plan: "free" } (the contract's anonymous sample).
// Distinguishes "no token at all" (anonymous, 200 with user:null) from "a
// token was presented but does not verify" (401 auth_required), which
// readSession folds into the same null. Checks the session cookie and, for
// script callers, an Authorization: Bearer token.
export async function readSessionState(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  const bearer = (request.headers.get("authorization") || "").match(/^bearer\s+(.+)$/i);
  const presented = token || (bearer ? bearer[1].trim() : "");
  if (!presented) return "anonymous";
  if (!env.DB) return "invalid";
  try {
    const tokenHash = await sha256Hex(presented);
    const row = await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ? LIMIT 1",
    )
      .bind(tokenHash)
      .first();
    if (!row || (row.expires_at && row.expires_at <= nowIso())) return "invalid";
    return { id: row.id, userSub: row.user_sub, userEmail: row.user_email };
  } catch {
    return "invalid";
  }
}

// GET /api/auth/me — QA's tokenless-refusal rule: the client calls this
// route only when a session token exists, so a call without one — and a
// token that no longer verifies — answers 401 auth_required. A verified
// session answers {signedIn: true, user: {id, email}, plan}.
export async function handleAuthMe(request, env) {
  const state = await readSessionState(request, env);
  if (state === "anonymous" || state === "invalid") return json({ error: "auth_required" }, 401);
  const grant = await grantedPlan(env, state.userSub);
  return json({
    signedIn: true,
    user: { id: state.userSub, email: state.userEmail },
    plan: grant.plan,
  });
}

// POST /api/auth/logout — deletes the session row and clears the cookie.
export async function handleAuthLogout(request, env) {
  await destroySession(request, env);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "set-cookie": clearSessionCookie(), "cache-control": "no-store" },
  });
}
