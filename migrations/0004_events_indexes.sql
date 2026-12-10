CREATE INDEX IF NOT EXISTS shipsite_events_name_time ON shipsite_events (name, occurred_at);
CREATE INDEX IF NOT EXISTS shipsite_events_sid ON shipsite_events (sid);
