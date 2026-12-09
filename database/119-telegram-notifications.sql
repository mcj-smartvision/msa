-- =====================================================
-- 119 — Telegram notifications (channels, one-time codes,
--        rules, outbox, admin settings)
-- Run in the Supabase SQL Editor after 118.
-- Idempotent: safe to run more than once.
-- =====================================================

-- -----------------------------------------------------
-- 1) Per-user channel connections
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_notification_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'telegram',
  chat_id TEXT,
  username TEXT,
  notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  -- Per-event switches: { "daily_report": true, "login": true, ... }
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  connected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_notification_connections_channel_check CHECK (channel IN ('telegram')),
  UNIQUE (user_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_unconnections_user ON public.user_notification_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_unconnections_chat ON public.user_notification_connections(channel, chat_id);

DROP TRIGGER IF EXISTS user_notification_connections_set_updated_at ON public.user_notification_connections;
CREATE TRIGGER user_notification_connections_set_updated_at
  BEFORE UPDATE ON public.user_notification_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------
-- 2) One-time connection codes (10-minute lifetime)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.telegram_connect_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  -- Set when /start <code> arrives; the confirm callback must match this chat.
  pending_chat_id TEXT,
  pending_username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tg_codes_user ON public.telegram_connect_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_tg_codes_code ON public.telegram_connect_codes(code);
CREATE INDEX IF NOT EXISTS idx_tg_codes_expires ON public.telegram_connect_codes(expires_at DESC);

-- -----------------------------------------------------
-- 3) Notification rules (event -> role, optional project scope)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  role TEXT NOT NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_rules_unique
  ON public.notification_rules (
    event_type,
    role,
    COALESCE(project_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

CREATE INDEX IF NOT EXISTS idx_notification_rules_event ON public.notification_rules(event_type);
CREATE INDEX IF NOT EXISTS idx_notification_rules_project ON public.notification_rules(project_id);

DROP TRIGGER IF EXISTS notification_rules_set_updated_at ON public.notification_rules;
CREATE TRIGGER notification_rules_set_updated_at
  BEFORE UPDATE ON public.notification_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------
-- 4) Outbox (immediate send first, cron retries failures)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'telegram',
  event_type TEXT NOT NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  link TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  dedupe_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  CONSTRAINT notification_outbox_status_check CHECK (status IN ('pending', 'sent', 'failed')),
  CONSTRAINT notification_outbox_channel_check CHECK (channel IN ('telegram'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_outbox_dedupe
  ON public.notification_outbox(dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notification_outbox_pending
  ON public.notification_outbox(status, created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_notification_outbox_recipient
  ON public.notification_outbox(recipient_id, created_at DESC);

DROP TRIGGER IF EXISTS notification_outbox_set_updated_at ON public.notification_outbox;
CREATE TRIGGER notification_outbox_set_updated_at
  BEFORE UPDATE ON public.notification_outbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------
-- 5) Small admin settings store (admin login alerts toggle)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS app_settings_set_updated_at ON public.app_settings;
CREATE TRIGGER app_settings_set_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------
-- 6) Row Level Security
-- -----------------------------------------------------
ALTER TABLE public.user_notification_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_connect_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Connections: a user sees and changes only their own row.
DROP POLICY IF EXISTS unconnections_select_own ON public.user_notification_connections;
CREATE POLICY unconnections_select_own ON public.user_notification_connections
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_system_admin());

DROP POLICY IF EXISTS unconnections_insert_own ON public.user_notification_connections;
CREATE POLICY unconnections_insert_own ON public.user_notification_connections
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS unconnections_update_own ON public.user_notification_connections;
CREATE POLICY unconnections_update_own ON public.user_notification_connections
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS unconnections_delete_own ON public.user_notification_connections;
CREATE POLICY unconnections_delete_own ON public.user_notification_connections
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS unconnections_admin_all ON public.user_notification_connections;
CREATE POLICY unconnections_admin_all ON public.user_notification_connections
  FOR ALL TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

-- Codes: the owner creates and reads own codes. The webhook uses the service role.
DROP POLICY IF EXISTS tg_codes_select_own ON public.telegram_connect_codes;
CREATE POLICY tg_codes_select_own ON public.telegram_connect_codes
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_system_admin());

DROP POLICY IF EXISTS tg_codes_insert_own ON public.telegram_connect_codes;
CREATE POLICY tg_codes_insert_own ON public.telegram_connect_codes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS tg_codes_admin_all ON public.telegram_connect_codes;
CREATE POLICY tg_codes_admin_all ON public.telegram_connect_codes
  FOR ALL TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

-- Rules, outbox and settings: admins only. Server jobs use the service role.
DROP POLICY IF EXISTS notification_rules_admin_all ON public.notification_rules;
CREATE POLICY notification_rules_admin_all ON public.notification_rules
  FOR ALL TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

DROP POLICY IF EXISTS notification_outbox_admin_all ON public.notification_outbox;
CREATE POLICY notification_outbox_admin_all ON public.notification_outbox
  FOR ALL TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

DROP POLICY IF EXISTS app_settings_admin_all ON public.app_settings;
CREATE POLICY app_settings_admin_all ON public.app_settings
  FOR ALL TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

-- -----------------------------------------------------
-- 7) Default rules and settings
-- -----------------------------------------------------
INSERT INTO public.notification_rules (event_type, role)
VALUES
  ('daily_report', 'project_manager'),
  ('daily_report', 'technical_office'),
  ('purchase_request', 'procurement_officer'),
  ('purchase_request', 'project_manager'),
  ('safety_report', 'hse_officer'),
  ('safety_report', 'project_manager')
ON CONFLICT DO NOTHING;

INSERT INTO public.app_settings (key, value)
VALUES ('admin_login_alerts', '{"enabled": false}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- -----------------------------------------------------
-- 8) Helper: list which of the given tables exist (for admin health check)
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_tables_exist(table_names text[])
RETURNS TABLE(table_name text) AS $$
  SELECT t.table_name::text
  FROM information_schema.tables t
  WHERE t.table_schema = 'public'
    AND t.table_name = ANY(table_names);
$$ LANGUAGE sql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.check_tables_exist(text[]) TO service_role;
