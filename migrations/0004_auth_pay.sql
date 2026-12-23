-- Auth + paid-plan stores (backend-contract.md data boundary). The free tier
-- keeps no server copy of anything; these tables hold only signed-in Plus
-- state and the orders that grant it.

-- The sign-in session store: the browser carries the raw token in a
-- shipsite_session cookie, D1 holds its SHA-256 (token_hash). The QA sign-in
-- fixture writes rows in exactly this shape.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_expires ON shipsite_sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_user ON shipsite_sessions (user_sub);

-- The signed-in visitor's cloud library (contract table "projects"). One row
-- per entry, upserted idempotently on (user_id, client_id).
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  style TEXT,
  source TEXT,
  fields_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_user_client ON projects (user_id, client_id);
CREATE INDEX IF NOT EXISTS idx_projects_user ON projects (user_id);

-- Orders: one row per checkout started. The plan grant is written only after
-- the payment is verified (webhook signature or return-time server-side
-- retrieval), so a pending or unverifiable order grants nothing.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'waffo',
  provider_order_id TEXT,
  amount_usd REAL,
  currency TEXT NOT NULL DEFAULT 'usd',
  mode TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_provider_order ON orders (provider_order_id);

-- The entitlement read by /api/auth/me and /api/pay/plan. A buyer of an older
-- tier (the carried build sold pro/studio) keeps exactly what was granted.
CREATE TABLE IF NOT EXISTS plans (
  user_id TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  period TEXT,
  active_until TEXT,
  updated_at TEXT NOT NULL
);

-- The contact form's canonical columns; backfill older rows stored as JSON.
ALTER TABLE shipsite_contact_messages ADD COLUMN name TEXT;
ALTER TABLE shipsite_contact_messages ADD COLUMN email TEXT;
ALTER TABLE shipsite_contact_messages ADD COLUMN message TEXT;
ALTER TABLE shipsite_contact_messages ADD COLUMN ip TEXT;
CREATE INDEX IF NOT EXISTS idx_contact_rate ON shipsite_contact_messages (ip, created_at);
UPDATE shipsite_contact_messages
  SET name = json_extract(payload, '$.name'),
      email = json_extract(payload, '$.email'),
      message = json_extract(payload, '$.message')
  WHERE payload IS NOT NULL AND message IS NULL;

-- The pre-contract build kept a server copy of citations; the contract's data
-- boundary forbids it (the bibliography lives in the visitor's browser).
DROP TABLE IF EXISTS citations;
