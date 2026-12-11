-- =====================================================
-- Planned progress confirmation — تأیید «طبق برنامه» و ورود دستی
-- Run once in Supabase SQL Editor after migration 121. Safe to re-run.
--
-- task_progress_updates stays the only progress source. Each row now says where it came from:
--   supervisor        : گزارش روزانهٔ سرپرست کارگاه (پیش‌فرض ردیف‌های موجود)
--   planned_confirmed : ردیف‌های ساخته‌شده از baseline پس از تأیید دفتر فنی/مدیر
--   manual            : ردیف‌های ساخته‌شده از بازهٔ دستی (شروع، پایان، درصد نهایی)
-- Every generated group is one batch, so the whole batch can be rolled back.
-- =====================================================

ALTER TABLE public.task_progress_updates
  ADD COLUMN IF NOT EXISTS source      text NOT NULL DEFAULT 'supervisor',
  ADD COLUMN IF NOT EXISTS batch_id    uuid,
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'task_progress_updates_source_check'
  ) THEN
    ALTER TABLE public.task_progress_updates
      ADD CONSTRAINT task_progress_updates_source_check
      CHECK (source IN ('supervisor', 'planned_confirmed', 'manual'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_task_progress_batch
  ON public.task_progress_updates (project_id, batch_id);

COMMENT ON COLUMN public.task_progress_updates.source IS
  'منبع رکورد: گزارش سرپرست، تأیید طبق برنامه، یا ورود دستی';
COMMENT ON COLUMN public.task_progress_updates.batch_id IS
  'شناسهٔ batch؛ همهٔ ردیف‌های یک تأیید/ورود دستی با هم برگشت‌پذیرند';

-- -----------------------------------------------------
-- Batches
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.task_progress_plan_batches (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid        NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  mode        text        NOT NULL CHECK (mode IN ('planned_confirmed', 'manual')),
  activity_ids uuid[]     NOT NULL DEFAULT '{}',
  row_count   integer     NOT NULL DEFAULT 0,
  note        text,
  created_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  rolled_back_at timestamptz,
  rolled_back_by uuid      REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS task_progress_plan_batches_project_idx
  ON public.task_progress_plan_batches (project_id, created_at DESC);

ALTER TABLE public.task_progress_plan_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_progress_plan_batches_select ON public.task_progress_plan_batches;
CREATE POLICY task_progress_plan_batches_select ON public.task_progress_plan_batches
  FOR SELECT TO authenticated
  USING (public.is_project_member(project_id) OR public.is_system_admin());

DROP POLICY IF EXISTS task_progress_plan_batches_write ON public.task_progress_plan_batches;
CREATE POLICY task_progress_plan_batches_write ON public.task_progress_plan_batches
  FOR ALL TO authenticated
  USING (public.is_project_member(project_id) OR public.is_system_admin())
  WITH CHECK (public.is_project_member(project_id) OR public.is_system_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_progress_plan_batches TO authenticated;
GRANT ALL ON public.task_progress_plan_batches TO service_role;

COMMENT ON TABLE public.task_progress_plan_batches IS
  'هر تأیید «طبق برنامه» یا ورود دستی یک batch است؛ برگشت، ردیف‌های همان batch را حذف می‌کند.';

-- Existing rows were all supervisor reports.
UPDATE public.task_progress_updates
SET source = 'supervisor'
WHERE source IS NULL;

NOTIFY pgrst, 'reload schema';
