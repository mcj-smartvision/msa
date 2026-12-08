-- =====================================================
-- Audit logging support (run after migration 117)
-- Makes audit_logs writable by authenticated users for their own actions
-- and readable by system admins, with user_id aligned to profiles/auth users.
-- =====================================================

-- Align user_id FK to profiles (auth users) instead of legacy public.users
ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_user_id_fkey;

ALTER TABLE public.audit_logs
  ADD CONSTRAINT audit_logs_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- RLS: admins can read all; each user can insert their own rows
DROP POLICY IF EXISTS "Admins can read audit logs" ON public.audit_logs;
CREATE POLICY "Admins can read audit logs"
  ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_system_admin());

DROP POLICY IF EXISTS audit_logs_insert_self ON public.audit_logs;
CREATE POLICY audit_logs_insert_self
  ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Helpful index for the activity feed query
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created
  ON public.audit_logs(user_id, created_at DESC);