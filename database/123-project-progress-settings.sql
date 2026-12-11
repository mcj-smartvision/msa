-- =====================================================
-- Progress history settings — تنظیم فقط‌خواندنی بودن تاریخچهٔ پیشرفت
-- Run once in Supabase SQL Editor after migration 122. Safe to re-run.
--
-- In the final version the site supervisor dashboard only reads progress history and the
-- supervisor records progress in the daily report. The switch is per project and checked on the
-- server, not only in the UI.
-- =====================================================

CREATE TABLE IF NOT EXISTS public.project_progress_settings (
  project_id           uuid        PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  history_read_only    boolean     NOT NULL DEFAULT false,
  updated_by           uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.project_progress_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS project_progress_settings_select ON public.project_progress_settings;
CREATE POLICY project_progress_settings_select ON public.project_progress_settings
  FOR SELECT TO authenticated
  USING (public.is_project_member(project_id) OR public.is_system_admin());

DROP POLICY IF EXISTS project_progress_settings_write ON public.project_progress_settings;
CREATE POLICY project_progress_settings_write ON public.project_progress_settings
  FOR ALL TO authenticated
  USING (public.is_project_member(project_id) OR public.is_system_admin())
  WITH CHECK (public.is_project_member(project_id) OR public.is_system_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_progress_settings TO authenticated;
GRANT ALL ON public.project_progress_settings TO service_role;

COMMENT ON TABLE public.project_progress_settings IS
  'تنظیمات تاریخچهٔ پیشرفت هر پروژه؛ history_read_only = ویرایش در صفحهٔ تاریخچه بسته است.';

NOTIFY pgrst, 'reload schema';
