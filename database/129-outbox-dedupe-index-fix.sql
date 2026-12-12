-- =====================================================
-- 129 — Fix notification_outbox per-recipient dedupe index
-- Run once in Supabase SQL Editor after 128. Idempotent.
--
-- Migration 128 created the unique index as a PARTIAL index
-- (WHERE dedupe_key IS NOT NULL). PostgREST upsert with
-- on_conflict=(dedupe_key, recipient_id) cannot use a partial
-- index, so every daily_report queue write failed with
-- 42P10 "no unique or exclusion constraint matching the
-- ON CONFLICT specification" and no Telegram message was queued.
--
-- Postgres treats NULLs as distinct in a unique index, so a
-- non-partial unique index still allows many rows with a NULL
-- dedupe_key while enforcing one row per (event, recipient).
-- =====================================================

-- Drop duplicate rows first so the unique index can be built.
-- Keep the earliest row of each (dedupe_key, recipient_id) group.
DELETE FROM public.notification_outbox a
USING public.notification_outbox b
WHERE a.dedupe_key IS NOT NULL
  AND a.dedupe_key = b.dedupe_key
  AND a.recipient_id = b.recipient_id
  AND (a.created_at, a.id) > (b.created_at, b.id);

DROP INDEX IF EXISTS public.idx_notification_outbox_dedupe_recipient_unique;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_outbox_dedupe_recipient_unique
  ON public.notification_outbox(dedupe_key, recipient_id);

NOTIFY pgrst, 'reload schema';

SELECT '129 outbox dedupe index fixed' AS status;
