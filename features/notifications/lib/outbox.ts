/**
 * @file features/notifications/lib/outbox.ts
 * @purpose صف اعلان: ارسال فوری، ثبت نتیجه و تلاش مجدد
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on features/notifications/lib/adapter, features/notifications/lib/config
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdapter } from '@/features/notifications/lib/adapter'
import {
  MAX_OUTBOX_ATTEMPTS,
  NOTIFY_CONCURRENCY,
  NOTIFY_SEND_TIMEOUT_MS,
  OUTBOX_RUN_BUDGET_MS,
} from '@/features/notifications/lib/config'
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

export interface OutboxRunResult {
  /** Rows this run started to send. */
  processed: number
  sent: number
  /** Rows that reached MAX_OUTBOX_ATTEMPTS or can never be sent. */
  failed: number
  /** Rows of this batch that are still `pending`; the next run retries them. */
  remaining: number
}

interface PendingRow {
  id: string
  recipient_id: string
  channel: NotificationChannel
  text: string
  attempts: number
}

/** Max rows per insert/select call, to keep the PostgREST URL short. */
const CHUNK_SIZE = 200

function chunk<T>(items: T[], size = CHUNK_SIZE): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

function toRow(input: EnqueueInput) {
  return {
    recipient_id: input.recipientId,
    channel: input.channel ?? 'telegram',
    event_type: input.eventType,
    project_id: input.projectId ?? null,
    text: input.text,
    link: input.link ?? null,
    dedupe_key: input.dedupeKey ?? null,
    status: 'pending' as OutboxStatus,
    attempts: 0,
  }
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
    .insert(toRow(input))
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

/**
 * Queue many rows in a few bulk inserts and send nothing yet. A row that
 * already has the same `dedupeKey` is skipped. Throws on a database error.
 */
export async function enqueueMany(
  client: SupabaseClient,
  inputs: EnqueueInput[]
): Promise<{ enqueued: number }> {
  let enqueued = 0
  for (const part of chunk(inputs)) {
    const { data, error } = await client
      .from('notification_outbox')
      .insert(part.map(toRow))
      .select('id')

    if (!error) {
      enqueued += data?.length ?? 0
      continue
    }
    // 23505 = one duplicate dedupe_key rejects the whole batch; retry row by row.
    if ((error as { code?: string }).code !== '23505') throw new Error(error.message)

    for (const row of part) {
      const single = await client
        .from('notification_outbox')
        .insert(row)
        .select('id')
        .maybeSingle()
      if (!single.error) {
        enqueued += 1
        continue
      }
      if ((single.error as { code?: string }).code !== '23505') {
        throw new Error(single.error.message)
      }
    }
  }
  return { enqueued }
}

/** Send one pending row and store its new state. */
async function sendPendingRow(
  client: SupabaseClient,
  row: PendingRow,
  timeoutMs: number
): Promise<OutboxStatus> {
  const adapter = getAdapter(row.channel)
  if (!adapter) {
    await client
      .from('notification_outbox')
      .update({ status: 'failed', last_error: `unknown channel ${row.channel}` })
      .eq('id', row.id)
    return 'failed'
  }

  const { data: connection } = await client
    .from('user_notification_connections')
    .select('chat_id, notifications_enabled')
    .eq('user_id', row.recipient_id)
    .eq('channel', row.channel)
    .maybeSingle()

  const chatId = (connection as { chat_id?: string | null } | null)?.chat_id ?? null
  const enabled = (connection as { notifications_enabled?: boolean } | null)?.notifications_enabled ?? false

  const attempts = Number(row.attempts) + 1

  if (!chatId || !enabled) {
    await client
      .from('notification_outbox')
      .update({ status: 'failed', attempts, last_error: 'recipient is not connected' })
      .eq('id', row.id)
    return 'failed'
  }

  const result = await adapter.send({ userId: row.recipient_id, chatId }, row.text, { timeoutMs })

  if (result.ok) {
    await client
      .from('notification_outbox')
      .update({ status: 'sent', attempts, sent_at: new Date().toISOString(), last_error: null })
      .eq('id', row.id)
    return 'sent'
  }

  const status: OutboxStatus = attempts >= MAX_OUTBOX_ATTEMPTS ? 'failed' : 'pending'
  await client
    .from('notification_outbox')
    .update({ status, attempts, last_error: result.error ?? 'send failed' })
    .eq('id', row.id)
  return status
}

/**
 * Read pending rows and retry them, oldest first. Rows are sent in parallel
 * with a short per-send timeout, and the run never waits longer than
 * `budgetMs`. Whatever is left stays `pending` for the next run.
 *
 * `dedupePrefix` limits the run to one batch, e.g. a fresh broadcast.
 */
export async function processOutbox(
  client: SupabaseClient,
  limit = 40,
  options?: { budgetMs?: number; dedupePrefix?: string }
): Promise<OutboxRunResult> {
  let query = client
    .from('notification_outbox')
    .select('id, recipient_id, channel, event_type, text, attempts')
    .eq('status', 'pending')
    .lt('attempts', MAX_OUTBOX_ATTEMPTS)

  if (options?.dedupePrefix) {
    query = query.like('dedupe_key', `${options.dedupePrefix}%`)
  }

  const { data } = await query.order('created_at', { ascending: true }).limit(limit)
  const rows = (data ?? []) as PendingRow[]

  const deadline = Date.now() + (options?.budgetMs ?? OUTBOX_RUN_BUDGET_MS)
  const counts = { processed: 0, sent: 0, failed: 0 }
  let cursor = 0

  const work = async (): Promise<void> => {
    while (cursor < rows.length) {
      const remainingMs = deadline - Date.now()
      if (remainingMs <= 0) return
      const row = rows[cursor]
      cursor += 1
      counts.processed += 1
      const status = await sendPendingRow(
        client,
        row,
        Math.min(NOTIFY_SEND_TIMEOUT_MS, remainingMs)
      )
      if (status === 'sent') counts.sent += 1
      else if (status === 'failed') counts.failed += 1
    }
  }

  const workers = Math.min(NOTIFY_CONCURRENCY, rows.length)
  await Promise.all(Array.from({ length: workers }, work))

  return {
    ...counts,
    remaining: rows.length - counts.sent - counts.failed,
  }
}
