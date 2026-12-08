-- =====================================================
-- ایندکس‌های عملکرد — برای تسریع داشبوردها و زمان‌بندی
-- Run once in Supabase SQL Editor
-- =====================================================
-- این migration فقط ایندکس می‌سازد؛ داده‌ای تغییر نمی‌کند.
-- هر دستور به‌صورت محافظه‌کارانه (defensive) نوشته شده است:
-- اگر جدولی وجود نداشته باشد، آن ایندکس رد می‌شود و ادامه می‌یابد.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='project_tasks') THEN
    CREATE INDEX IF NOT EXISTS idx_project_tasks_project_parent
      ON public.project_tasks (project_id, parent_id);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='task_progress_updates') THEN
    CREATE INDEX IF NOT EXISTS idx_task_progress_updates_project_created
      ON public.task_progress_updates (project_id, created_at);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='project_members') THEN
    CREATE INDEX IF NOT EXISTS idx_project_members_user_active
      ON public.project_members (user_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_project_members_project_active
      ON public.project_members (project_id, is_active);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='projects') THEN
    CREATE INDEX IF NOT EXISTS idx_projects_is_active
      ON public.projects (is_active);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='task_dependencies') THEN
    CREATE INDEX IF NOT EXISTS idx_task_dependencies_project
      ON public.task_dependencies (project_id);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='progress_snapshots') THEN
    CREATE INDEX IF NOT EXISTS idx_progress_snapshots_project
      ON public.progress_snapshots (project_id);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
