/**
 * @file features/notifications/lib/outbox.ts
 * @purpose صف اعلان: ارسال فوری، ثبت نتیجه و تلاش مجدد
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on features/notifications/lib/adapter, features/notifications/lib/config
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdapter } from '@/features/notifications/lib/adapter'
import { MAX_OUTBOX_ATTEMPTS } from '@/features/notifications/lib/config'
import type { NotificationChannel, OutboxStatus } from '@/features/notifications/lib/types'

export interface EnqueueInput {
  recipientId: string
  chatId: string
  channel?: NotificationChannel
  eventType: string
  projectId?: string | null
  text: string
  link?: string | null
  dedupeKey?: string | null
}

export type EnqueueResult = {
  status: OutboxStatus
  skipped: boolean
  error?: string
  duplicate?: boolean
}

/**
 * Write the outbox row first, then try to send in the same request.
 * A failed send stays `pending` for the cron retry (or becomes `failed`
 * once MAX_OUTBOX_ATTEMPTS is reached). Never throws.
 */
export async function enqueueAndSend(
  client: SupabaseClient,
  input: EnqueueInput,
  options?: { timeoutMs?: number }
): Promise<EnqueueResult> {
  const channel: NotificationChannel = input.channel ?? 'telegram'
  const adapter = getAdapter(channel)
  if (!adapter) return { status: 'failed', skipped: true, error: `unknown channel ${channel}` }

  const { data: inserted, error } = await client
    .from('notification_outbox')
    .insert({
      recipient_id: input.recipientId,
      channel,
      event_type: input.eventType,
      project_id: input.projectId ?? null,
      text: input.text,
      link: input.link ?? null,
      dedupe_key: input.dedupeKey ?? null,
      status: 'pending',
      attempts: 0,
    })
    .select('id')
    .maybeSingle()

  if (error) {
    // 23505 = duplicate dedupe_key: the same event was already queued.
    if ((error as { code?: string }).code === '23505') {
      return { status: 'sent', skipped: true, duplicate: true }
    }
    return { status: 'failed', skipped: false, error: error.message }
  }

  const rowId = inserted?.id as string | undefined
  if (!rowId) return { status: 'failed', skipped: false, error: 'outbox insert returned no id' }

  const result = await adapter.send(
    { userId: input.recipientId, chatId: input.chatId },
    input.text,
    { timeoutMs: options?.timeoutMs }
  )

  if (result.ok) {
    await client
      .from('notification_outbox')
      .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
      .eq('id', rowId)
    return { status: 'sent', skipped: false }
  }

  const disabled = result.disableConnection === true
  const attempts = 1
  const status: OutboxStatus = attempts >= MAX_OUTBOX_ATTEMPTS ? 'failed' : 'pending'

  await client
    .from('notification_outbox')
    .update({
      status,
      attempts,
      last_error: disabled ? 'recipient blocked the bot' : (result.error ?? 'send failed'),
    })
    .eq('id', rowId)

  if (disabled) {
    await client
      .from('user_notification_connections')
      .update({ notifications_enabled: false })
      .eq('user_id', input.recipientId)
      .eq('channel', channel)
  }

  return { status, skipped: false, error: result.error }
}

/** Read pending rows and retry them, oldest first. */
export async function processOutbox(
  client: SupabaseClient,
  limit = 40
): Promise<{ processed: number; sent: number; failed: number }> {
  const { data: rows } = await client
    .from('notification_outbox')
    .select('id, recipient_id, channel, event_type, text, attempts')
    .eq('status', 'pending')
    .lt('attempts', MAX_OUTBOX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(limit)

  let sent = 0
  let failed = 0
  let processed = 0

  for (const raw of rows ?? []) {
    const row = raw as {
      id: string
      recipient_id: string
      channel: NotificationChannel
      text: string
      attempts: number
    }
    processed += 1
    const adapter = getAdapter(row.channel)
    if (!adapter) {
      await client
        .from('notification_outbox')
        .update({ status: 'failed', last_error: `unknown channel ${row.channel}` })
        .eq('id', row.id)
      failed += 1
      continue
    }

    const { data: connection } = await client
      .from('user_notification_connections')
      .select('chat_id, notifications_enabled')
      .eq('user_id', row.recipient_id)
      .eq('channel', row.channel)
      .maybeSingle()

    const chatId = (connection as { chat_id?: string | null } | null)?.chat_id ?? null
    const enabled = (connection as { notifications_enabled?: boolean } | null)?.notifications_enabled ?? false

    if (!chatId || !enabled) {
      await client
        .from('notification_outbox')
        .update({
          status: 'failed',
          attempts: Number(row.attempts) + 1,
          last_error: 'recipient is not connected',
        })
        .eq('id', row.id)
      failed += 1
      continue
    }

    const result = await adapter.send({ userId: row.recipient_id, chatId }, row.text)
    const attempts = Number(row.attempts) + 1

    if (result.ok) {
      await client
        .from('notification_outbox')
        .update({ status: 'sent', attempts, sent_at: new Date().toISOString(), last_error: null })
        .eq('id', row.id)
      sent += 1
    } else {
      const status: OutboxStatus = attempts >= MAX_OUTBOX_ATTEMPTS ? 'failed' : 'pending'
      await client
        .from('notification_outbox')
        .update({ status, attempts, last_error: result.error ?? 'send failed' })
        .eq('id', row.id)
      if (status === 'failed') failed += 1
    }
  }

  return { processed, sent, failed }
}
