-- =====================================================
-- Stored overhead allocations (history, insert-only) + per-activity flags
-- Run once in Supabase SQL Editor after 123-project-progress-settings.sql
--
-- Monthly overhead itself stays in project_overhead_workbooks (schema 98):
-- the accountant matrix is the input, this table is the computed history.
-- A month's allocation is always a new set of rows; past months are never
-- rewritten (a correction lands in the discovery month with a note).
-- Leaf / baseline facts live on the schedule rows the engine already reads:
-- project_tasks is the canonical activity table (schedule_activities is a
-- view over it); packages in workshop_packages get the same three columns.
-- =====================================================

CREATE TABLE IF NOT EXISTS public.overhead_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  -- null only for the project-level 'unabsorbed' row
  activity_id UUID REFERENCES public.project_tasks(id) ON DELETE CASCADE,
  -- first Gregorian day of the Jalali month (period_month '1405-09' in text)
  period_month DATE NOT NULL,
  period_label TEXT NOT NULL,
  basis TEXT NOT NULL CHECK (basis IN ('actual', 'planned', 'fallback_planned_no_actual', 'unabsorbed')),
  kind TEXT NOT NULL CHECK (kind IN ('actual', 'planned')),
  weight NUMERIC NOT NULL DEFAULT 0,
  delta_percent NUMERIC NOT NULL DEFAULT 0,
  weighted_progress NUMERIC NOT NULL DEFAULT 0,
  denominator NUMERIC NOT NULL DEFAULT 0,
  share_ratio NUMERIC NOT NULL DEFAULT 0,
  allocated_amount NUMERIC NOT NULL DEFAULT 0,
  month_amount NUMERIC NOT NULL DEFAULT 0,
  percent_start NUMERIC NOT NULL DEFAULT 0,
  percent_end NUMERIC NOT NULL DEFAULT 0,
  is_rounding_remainder BOOLEAN NOT NULL DEFAULT false,
  note TEXT,
  calculated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.overhead_allocations IS
  'سابقهٔ تخصیص بالاسری ماهانه به فعالیت‌های برگ. هر محاسبه یک دسته ردیف تازه است؛ ردیف‌های قدیمی بازنویسی نمی‌شوند.';

CREATE INDEX IF NOT EXISTS idx_overhead_allocations_project_month
  ON public.overhead_allocations (project_id, period_month, calculated_at DESC);
CREATE INDEX IF NOT EXISTS idx_overhead_allocations_activity
  ON public.overhead_allocations (activity_id, period_month);

ALTER TABLE public.overhead_allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS overhead_allocations_select ON public.overhead_allocations;
CREATE POLICY overhead_allocations_select ON public.overhead_allocations
  FOR SELECT USING (public.is_project_member(project_id) OR public.is_system_admin());

DROP POLICY IF EXISTS overhead_allocations_write ON public.overhead_allocations;
CREATE POLICY overhead_allocations_write ON public.overhead_allocations
  FOR ALL USING (public.is_project_member(project_id) OR public.is_system_admin())
  WITH CHECK (public.is_project_member(project_id) OR public.is_system_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.overhead_allocations TO authenticated, service_role;

-- Realtime: the accountant per-capita table subscribes to INSERTs on this
-- table (filter project_id=eq....) and reloads without a page refresh.
-- The SELECT RLS policy above is what lets a project member receive rows;
-- without the publication entry no event ever leaves Postgres.
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.overhead_allocations;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- Leaf flag: computed columns on the schedule views, stored flags here.
-- is_leaf is a stored snapshot (the leaf structure changes when activities
-- are added), has_baseline marks rows present at baseline freeze, and
-- weight_revision_log records every weight change with its date.
ALTER TABLE public.project_tasks
  ADD COLUMN IF NOT EXISTS is_leaf BOOLEAN,
  ADD COLUMN IF NOT EXISTS has_baseline BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS weight_revision_log JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.workshop_packages
  ADD COLUMN IF NOT EXISTS is_leaf BOOLEAN,
  ADD COLUMN IF NOT EXISTS has_baseline BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS weight_revision_log JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.project_tasks.is_leaf IS
  'برگ بودن فعالیت در آخرین ساختار برنامه؛ null یعنی هنوز ثبت نشده و برگ از ساختار محاسبه می‌شود.';
COMMENT ON COLUMN public.project_tasks.has_baseline IS
  'فعالیت از ابتدا در باسلاین بوده (true) یا بعداً با تغییر کارفرما اضافه شده (false).';
COMMENT ON COLUMN public.project_tasks.weight_revision_log IS
  'تاریخچهٔ تغییر وزن: [{date, old_weight, new_weight, reason}]';

NOTIFY pgrst, 'reload schema';
