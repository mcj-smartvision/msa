-- ============================================
-- 127 — مرکز پایش سیستم (داخل برنامه)
-- اجرا در Supabase SQL Editor (بعد از 126)
-- ============================================

-- 1. جدول رویدادها (اگر 126 اجرا نشده باشد؛ idempotent)
CREATE TABLE IF NOT EXISTS public.monitoring_events (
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

CREATE INDEX IF NOT EXISTS idx_monitoring_events_dedupe ON public.monitoring_events(dedupe_key);
CREATE INDEX IF NOT EXISTS idx_monitoring_events_status ON public.monitoring_events(status);
CREATE INDEX IF NOT EXISTS idx_monitoring_events_first_seen ON public.monitoring_events(first_seen_at DESC);

-- ستون‌های تأیید روی monitoring_events
ALTER TABLE public.monitoring_events
  ADD COLUMN IF NOT EXISTS acknowledged BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS acknowledged_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS note TEXT,
  ADD COLUMN IF NOT EXISTS link TEXT;

CREATE INDEX IF NOT EXISTS idx_monitoring_events_ack
  ON public.monitoring_events(acknowledged);

-- 2. جدول تاریخچه سلامت
CREATE TABLE IF NOT EXISTS public.health_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ok BOOLEAN NOT NULL,
  response_ms INTEGER,
  component TEXT NOT NULL CHECK (component IN ('database','api','storage')),
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_health_checks_checked_at
  ON public.health_checks(checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_checks_component_checked
  ON public.health_checks(component, checked_at DESC);

-- 3. RLS: خواندن فقط ادمین سیستم (is_system_admin)، نوشتن فقط service role
ALTER TABLE public.monitoring_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "monitoring_events_admin_select" ON public.monitoring_events;
DROP POLICY IF EXISTS "monitoring_events_admin_ack" ON public.monitoring_events;
DROP POLICY IF EXISTS "health_checks_admin_select" ON public.health_checks;

-- فقط SELECT برای ادمین (سازگار با is_system_admin فعلی: mojtaba421)
CREATE POLICY "monitoring_events_admin_select" ON public.monitoring_events
  FOR SELECT TO authenticated USING (public.is_system_admin());

-- تأیید فقط از مسیر سرور/API؛ اینجا هم ادمین می‌تواند acknowledged/note به‌روزرسانی کند
CREATE POLICY "monitoring_events_admin_ack" ON public.monitoring_events
  FOR UPDATE TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY "health_checks_admin_select" ON public.health_checks
  FOR SELECT TO authenticated USING (public.is_system_admin());

-- service role policy (نوشتن از سرور) — اگر قبلاً نیست اضافه می‌شود
DROP POLICY IF EXISTS "service_role_all_monitoring_events" ON public.monitoring_events;
CREATE POLICY "service_role_all_monitoring_events" ON public.monitoring_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_health_checks" ON public.health_checks;
CREATE POLICY "service_role_all_health_checks" ON public.health_checks
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Realtime publication برای monitoring_events و health_checks
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.monitoring_events;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.health_checks;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- REPLICA IDENTITY FULL برای فیلتر روی Realtime
ALTER TABLE public.monitoring_events REPLICA IDENTITY FULL;
ALTER TABLE public.health_checks REPLICA IDENTITY FULL;

-- 5. پاک‌سازی سلامت قدیمی‌تر از 30 روز (اجرای دستی/کرون)
DELETE FROM public.health_checks WHERE checked_at < now() - INTERVAL '30 days';
