-- =====================================================
-- 128 — Daily report Telegram edit tracking
-- Run once in Supabase SQL Editor after 127.
-- Idempotent: safe to run more than once.
--
-- Stores, per recipient, the Telegram message id of the rich
-- daily-workshop-report message so a re-submit edits that message
-- instead of sending a new one. Also mirrors the last send on the
-- report row itself when the daily_reports table exists.
-- =====================================================

ALTER TABLE public.notification_outbox
  ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT,
  ADD COLUMN IF NOT EXISTS telegram_message_id BIGINT,
  ADD COLUMN IF NOT EXISTS reply_markup JSONB;

COMMENT ON COLUMN public.notification_outbox.telegram_chat_id IS
  'Chat the rich daily report was sent to (for editMessageText).';
COMMENT ON COLUMN public.notification_outbox.reply_markup IS
  'Inline keyboard JSON sent with the message (e.g. report link button).';

CREATE INDEX IF NOT EXISTS idx_notification_outbox_dedupe_recipient
  ON public.notification_outbox(dedupe_key, recipient_id)
  WHERE dedupe_key IS NOT NULL;

-- The old global dedupe index rejected every later recipient of the same
-- event. Replace it with one key per (event, recipient), which is also
-- what the edit-on-resubmit flow looks up.
DROP INDEX IF EXISTS public.idx_notification_outbox_dedupe;
CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_outbox_dedupe_recipient_unique
  ON public.notification_outbox(dedupe_key, recipient_id)
  WHERE dedupe_key IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'daily_reports'
  ) THEN
    EXECUTE 'ALTER TABLE public.daily_reports ADD COLUMN IF NOT EXISTS telegram_message_id BIGINT';
    EXECUTE 'ALTER TABLE public.daily_reports ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT';
    EXECUTE 'COMMENT ON COLUMN public.daily_reports.telegram_message_id IS ''Last Telegram message id for this daily report (rich report bot).''';
    EXECUTE 'COMMENT ON COLUMN public.daily_reports.telegram_chat_id IS ''Last Telegram chat id for this daily report (rich report bot).''';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

SELECT '128 daily-report telegram edit ready' AS status;
