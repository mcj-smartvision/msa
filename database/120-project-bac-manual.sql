-- =====================================================
-- Manual BAC (budget at completion) with change control
-- Run once in Supabase SQL Editor. Safe to re-run; existing data is not touched.
--
-- Adds editable BAC to project_cost_estimates plus a history table.
-- Existing rows keep NULL bac_value; the app falls back to the calculated BAC
-- until a manager saves one, so no dashboard number changes on deploy.
-- =====================================================

ALTER TABLE public.project_cost_estimates
  ADD COLUMN IF NOT EXISTS bac_value         numeric CHECK (bac_value IS NULL OR bac_value > 0),
  ADD COLUMN IF NOT EXISTS bac_source       text    CHECK (bac_source IS NULL OR bac_source IN ('manual', 'calculated')),
  ADD COLUMN IF NOT EXISTS bac_initial_value numeric CHECK (bac_initial_value IS NULL OR bac_initial_value > 0),
  ADD COLUMN IF NOT EXISTS bac_changed_by   uuid    REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bac_changed_at   timestamptz;

CREATE TABLE IF NOT EXISTS public.project_bac_history (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid        NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  old_value   numeric,
  new_value   numeric     NOT NULL CHECK (new_value > 0),
  reason      text        NOT NULL,
  changed_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_bac_history_project_idx
  ON public.project_bac_history (project_id, changed_at DESC);

ALTER TABLE public.project_bac_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS project_bac_history_select ON public.project_bac_history;
CREATE POLICY project_bac_history_select ON public.project_bac_history
  FOR SELECT TO authenticated
  USING (public.is_project_member(project_id) OR public.is_system_admin());

DROP POLICY IF EXISTS project_bac_history_insert ON public.project_bac_history;
CREATE POLICY project_bac_history_insert ON public.project_bac_history
  FOR INSERT TO authenticated
  WITH CHECK (public.pce_is_project_manager(project_id) OR public.is_system_admin());

GRANT SELECT, INSERT ON public.project_bac_history TO authenticated;
GRANT ALL ON public.project_bac_history TO service_role;

NOTIFY pgrst, 'reload schema';
