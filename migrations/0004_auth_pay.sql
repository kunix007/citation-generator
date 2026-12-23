-- Auth + paid-plan stores (backend-contract.md data boundary). The free tier
-- keeps no server copy of anything; these tables hold only signed-in Plus
-- state and the orders that grant it.

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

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

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tier TEXT NOT NULL,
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
UPDATE shipsite_contact_messages
  SET name = json_extract(payload, '$.name'),
      email = json_extract(payload, '$.email'),
      message = json_extract(payload, '$.message')
  WHERE payload IS NOT NULL;

-- The pre-contract build kept a server copy of citations; the contract's data
-- boundary forbids it (the bibliography lives in the visitor's browser).
DROP TABLE IF EXISTS citations;
