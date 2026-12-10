-- =====================================================
-- SitePilot: editable «محل» for schedule activities
-- Run in Supabase SQL Editor after migration 120
-- =====================================================

ALTER TABLE public.project_tasks ADD COLUMN IF NOT EXISTS location TEXT;

COMMENT ON COLUMN public.project_tasks.location IS
  'محل اجرای فعالیت برنامه — از ستون «محل» در جدول برنامه ویرایش می‌شود.';
