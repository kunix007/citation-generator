-- Site measurement (owner-accounts.md "Events"): one row per event the site
-- reports through POST /api/_site/events. No visitor identity: sid stays
-- empty unless runtimePrivacy.analytics is "session" with consent.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events (occurred_at);
