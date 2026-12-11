-- =====================================================
-- Enable Realtime on overhead_allocations (already-created table)
-- Run once in Supabase SQL Editor if 124 was applied before this fix.
-- Safe to run again: adding a table that is already in the publication
-- raises duplicate_object, which is caught below.
-- =====================================================

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.overhead_allocations;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- INSERT events carry the full new row by default; no replica change needed.
-- The receiving client still needs the SELECT RLS policy from 124
-- (overhead_allocations_select) to see its project's rows.
