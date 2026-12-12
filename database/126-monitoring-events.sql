-- monitoring_events: جدول رویدادهای مانیتورینگ و هشداردهی
-- برای سیستم مانیتورینگ تلگرام مستقل (ربات پشتیبانی فنی)

CREATE TABLE IF NOT EXISTS monitoring_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical','warning','info')),
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  last_sent_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  resolved_at TIMESTAMPTZ,
  project_id UUID
);

CREATE INDEX IF NOT EXISTS idx_monitoring_events_dedupe ON monitoring_events(dedupe_key);
CREATE INDEX IF NOT EXISTS idx_monitoring_events_status ON monitoring_events(status);
CREATE INDEX IF NOT EXISTS idx_monitoring_events_first_seen ON monitoring_events(first_seen_at DESC);

-- RLS: only service role can read/write
ALTER TABLE monitoring_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_all_monitoring_events" ON monitoring_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);
