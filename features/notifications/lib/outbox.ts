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
  replyMarkup?: unknown
  /** When set, a repeat with the same dedupeKey edits the old Telegram message instead of sending a new one. */
  editOnDuplicate?: boolean
}

export type EnqueueResult = {
  status: OutboxStatus
  skipped: boolean
  error?: string
  duplicate?: boolean
  edited?: boolean
  messageId?: number
  outboxId?: string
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
  link?: string | null
  attempts: number
  telegram_chat_id?: string | null
  telegram_message_id?: number | string | null
  dedupe_key?: string | null
  event_type?: string | null
  project_id?: string | null
  reply_markup?: unknown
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
    telegram_chat_id: input.chatId,
    ...(input.replyMarkup != null ? { reply_markup: input.replyMarkup } : {}),
  }
}

function isRichDailyReportRow(row: PendingRow): boolean {
  return (
    row.event_type === 'daily_report' &&
    typeof row.dedupe_key === 'string' &&
    row.dedupe_key.startsWith('daily_report:')
  )
}

function reportButtonMarkup(link: string | null | undefined): unknown {
  const url = typeof link === 'string' && link.trim() ? link.trim() : null
  if (!url) return undefined
  return { inline_keyboard: [[{ text: 'مشاهده کامل گزارش', url }]] }
}

type ExistingOutboxRow = {
  id: string
  telegram_chat_id?: string | null
  telegram_message_id?: number | string | null
  status?: string | null
}

async function findExistingOutboxRow(
  client: SupabaseClient,
  dedupeKey: string,
  recipientId: string
): Promise<ExistingOutboxRow | null> {
  const { data, error } = await client
    .from('notification_outbox')
    .select('id, telegram_chat_id, telegram_message_id, status')
    .eq('dedupe_key', dedupeKey)
    .eq('recipient_id', recipientId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!error && data) return data as ExistingOutboxRow

  // Before migration 128 the dedupe key alone was unique: match by key only.
  const { data: legacy, error: legacyError } = await client
    .from('notification_outbox')
    .select('id, telegram_chat_id, telegram_message_id, status')
    .eq('dedupe_key', dedupeKey)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (legacyError || !legacy) return null
  return legacy as ExistingOutboxRow
}

async function storeTelegramMessageId(
  client: SupabaseClient,
  outboxId: string,
  chatId: string,
  messageId: number,
  attempts?: number
): Promise<void> {
  await client
    .from('notification_outbox')
    .update({
      telegram_chat_id: chatId,
      telegram_message_id: messageId,
      status: 'sent',
      sent_at: new Date().toISOString(),
      last_error: null,
      ...(attempts != null ? { attempts } : {}),
    } as never)
    .eq('id', outboxId)
}

/**
 * Edit an existing outbox row's Telegram message, or send a fresh message
 * when there is nothing editable. Updates the stored ids either way.
 */
async function editOrResendExisting(
  client: SupabaseClient,
  existing: ExistingOutboxRow,
  input: EnqueueInput,
  timeoutMs?: number
): Promise<EnqueueResult> {
  const channel: NotificationChannel = input.channel ?? 'telegram'
  const adapter = getAdapter(channel)
  if (!adapter) return { status: 'failed', skipped: true, error: `unknown channel ${channel}`, outboxId: existing.id }

  const chatId = String(existing.telegram_chat_id ?? input.chatId)
  const oldMessageId =
    existing.telegram_message_id != null ? Number(existing.telegram_message_id) : null

  if (adapter.edit && oldMessageId != null && Number.isFinite(oldMessageId) && oldMessageId > 0) {
    const edited = await adapter.edit(
      { userId: input.recipientId, chatId },
      oldMessageId,
      input.text,
      { timeoutMs, replyMarkup: input.replyMarkup }
    )
    if (edited.ok) {
      await storeTelegramMessageId(client, existing.id, chatId, oldMessageId)
      await client
        .from('notification_outbox')
        .update({ text: input.text, link: input.link ?? null } as never)
        .eq('id', existing.id)
      return { status: 'sent', skipped: false, edited: true, messageId: oldMessageId, outboxId: existing.id }
    }
    if (/message is not modified/i.test(edited.error ?? '')) {
      return { status: 'sent', skipped: false, edited: true, messageId: oldMessageId, outboxId: existing.id }
    }
    // Edit failed (deleted message, too old, ...): fall through to a fresh send.
  }

  const sent = await adapter.send(
    { userId: input.recipientId, chatId: input.chatId },
    input.text,
    { timeoutMs, replyMarkup: input.replyMarkup }
  )
  if (sent.ok) {
    if (sent.messageId != null) {
      await storeTelegramMessageId(client, existing.id, input.chatId, sent.messageId)
    } else {
      await client
        .from('notification_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null, text: input.text, link: input.link ?? null } as never)
        .eq('id', existing.id)
    }
    return { status: 'sent', skipped: false, messageId: sent.messageId, outboxId: existing.id }
  }
  return { status: 'failed', skipped: false, error: sent.error, outboxId: existing.id }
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
      if (input.editOnDuplicate && input.dedupeKey) {
        const existing = await findExistingOutboxRow(client, input.dedupeKey, input.recipientId)
        if (existing) {
          return editOrResendExisting(client, existing, input, options?.timeoutMs)
        }
      }
      // Without an editable row (migration 128 not applied yet), a duplicate
      // dedupe key still means "already handled" — never send a second copy.
      return { status: 'sent', skipped: true, duplicate: true }
    }
    // Columns from migration 128 may be missing on an older database:
    // retry once without them so delivery still works.
    if (/telegram_chat_id|telegram_message_id|schema cache/i.test(error.message)) {
      const { telegram_chat_id: _c, reply_markup: _r, ...legacyRow } = toRow(input) as ReturnType<typeof toRow> & {
        telegram_chat_id?: string
        reply_markup?: unknown
      }
      void _c
      void _r
      const retry = await client.from('notification_outbox').insert(legacyRow).select('id').maybeSingle()
      if (!retry.error && retry.data?.id) {
        const retryResult = await adapter.send(
          { userId: input.recipientId, chatId: input.chatId },
          input.text,
          { timeoutMs: options?.timeoutMs, replyMarkup: input.replyMarkup }
        )
        if (retryResult.ok) {
          await client
            .from('notification_outbox')
            .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
            .eq('id', String(retry.data.id))
          return { status: 'sent', skipped: false, messageId: retryResult.messageId, outboxId: String(retry.data.id) }
        }
        return { status: 'pending', skipped: false, error: retryResult.error, outboxId: String(retry.data.id) }
      }
      if ((retry.error as { code?: string } | null)?.code === '23505' && input.editOnDuplicate && input.dedupeKey) {
        const existing = await findExistingOutboxRow(client, input.dedupeKey, input.recipientId)
        if (existing) return editOrResendExisting(client, existing, input, options?.timeoutMs)
      }
    }
    return { status: 'failed', skipped: false, error: error.message }
  }

  const rowId = inserted?.id as string | undefined
  if (!rowId) return { status: 'failed', skipped: false, error: 'outbox insert returned no id' }

  const result = await adapter.send(
    { userId: input.recipientId, chatId: input.chatId },
    input.text,
    { timeoutMs: options?.timeoutMs, replyMarkup: input.replyMarkup }
  )

  if (result.ok) {
    if (result.messageId != null) {
      await storeTelegramMessageId(client, rowId, input.chatId, result.messageId)
    } else {
      await client
        .from('notification_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
        .eq('id', rowId)
    }
    return { status: 'sent', skipped: false, messageId: result.messageId, outboxId: rowId }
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
 * Ensure one pending outbox row per recipient for this event and return
 * immediately. Nothing is sent here: processOutbox (inline or cron) owns
 * the Telegram call, so the saving request never waits on Telegram.
 * A repeat with the same dedupeKey updates the existing rows' text instead
 * of creating a second message; the sender edits the stored message.
 * Throws only on a database error the caller may log. Never calls Telegram.
 */
export async function ensureOutboxRow(
  client: SupabaseClient,
  input: EnqueueInput
): Promise<{ enqueued: number; updated: number }> {
  const { data, error } = await client
    .from('notification_outbox')
    .upsert(toRow(input), {
      onConflict: 'dedupe_key,recipient_id',
      ignoreDuplicates: false,
    } as never)
    .select('id')

  if (!error) {
    // Upsert merges into the existing row on conflict and keeps its old
    // status/message id. Re-queue by (dedupe_key, recipient_id) so
    // processOutbox edits the stored Telegram message instead of leaving
    // it stuck pending. For a brand-new row this update is a no-op in
    // effect (same values), kept for one code path.
    if (input.dedupeKey) {
      await client
        .from('notification_outbox')
        .update({
          text: input.text,
          link: input.link ?? null,
          telegram_chat_id: input.chatId,
          ...(input.replyMarkup != null ? { reply_markup: input.replyMarkup } : {}),
          status: 'pending' as OutboxStatus,
          attempts: 0,
        } as never)
        .eq('dedupe_key', input.dedupeKey)
        .eq('recipient_id', input.recipientId)
      return { enqueued: 0, updated: 1 }
    }
    return { enqueued: data?.length ?? 0, updated: 0 }
  }

  const code = (error as { code?: string }).code
  if (code === '23505' && input.dedupeKey) {
    const existing = await findExistingOutboxRow(client, input.dedupeKey, input.recipientId)
    if (existing) {
      await client
        .from('notification_outbox')
        .update({
          text: input.text,
          link: input.link ?? null,
          telegram_chat_id: input.chatId,
          ...(input.replyMarkup != null ? { reply_markup: input.replyMarkup } : {}),
          // A row already sent is edited by processOutbox once it becomes
          // actionable again; an unsent row is simply re-queued.
          status: 'pending' as OutboxStatus,
          attempts: 0,
        } as never)
        .eq('id', existing.id)
      return { enqueued: 0, updated: 1 }
    }
  }

  // Migration 128 not applied yet (no per-recipient unique index / columns):
  // fall back to a plain insert so the message still goes out once.
  // 42P10 = ON CONFLICT target has no matching unique index (partial index
  // left by migration 128 before 129) — plain insert + update is the fix.
  if (
    /telegram_chat_id|telegram_message_id|reply_markup|dedupe_key,recipient_id|schema cache|Could not find the table|42P10|no unique or exclusion constraint/i.test(
      error.message
    ) ||
    (error as { code?: string }).code === '42P10'
  ) {
    const { telegram_chat_id: _c, reply_markup: _r, ...legacyRow } = toRow(input) as ReturnType<typeof toRow> & {
      telegram_chat_id?: string
      reply_markup?: unknown
    }
    void _c
    void _r
    const inserted = await client.from('notification_outbox').insert(legacyRow).select('id')
    if (inserted.error && (inserted.error as { code?: string }).code === '23505' && input.dedupeKey) {
      const existing = await findExistingOutboxRow(client, input.dedupeKey, input.recipientId)
      if (existing) {
        await client
          .from('notification_outbox')
          .update({
            text: input.text,
            link: input.link ?? null,
            status: 'pending' as OutboxStatus,
            attempts: 0,
          } as never)
          .eq('id', existing.id)
        return { enqueued: 0, updated: 1 }
      }
    }
    if (inserted.error) throw new Error(inserted.error.message)
    return { enqueued: inserted.data?.length ?? 0, updated: 0 }
  }

  throw new Error(error.message)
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
): Promise<{ status: OutboxStatus; error?: string }> {
  const adapter = getAdapter(row.channel)
  if (!adapter) {
    await client
      .from('notification_outbox')
      .update({ status: 'failed', last_error: `unknown channel ${row.channel}` } as never)
      .eq('id', row.id)
    return { status: 'failed', error: `unknown channel ${row.channel}` }
  }

  const { data: connection } = await client
    .from('user_notification_connections')
    .select('chat_id, notifications_enabled')
    .eq('user_id', row.recipient_id)
    .eq('channel', row.channel)
    .maybeSingle()

  const chatId = (row.telegram_chat_id as string | null | undefined) ??
    (connection as { chat_id?: string | null } | null)?.chat_id ?? null
  const enabled = (connection as { notifications_enabled?: boolean } | null)?.notifications_enabled ?? Boolean(row.telegram_chat_id)

  const attempts = Number(row.attempts) + 1

  if (!chatId || !enabled) {
    await client
      .from('notification_outbox')
      .update({ status: 'failed', attempts, last_error: 'recipient is not connected' } as never)
      .eq('id', row.id)
    return { status: 'failed', error: 'recipient is not connected' }
  }

  const replyMarkup =
    (row as PendingRow & { reply_markup?: unknown }).reply_markup ??
    (isRichDailyReportRow(row) ? reportButtonMarkup(row.link) : undefined)
  const oldMessageId =
    row.telegram_message_id != null ? Number(row.telegram_message_id) : null
  const canEdit =
    isRichDailyReportRow(row) &&
    adapter.edit &&
    oldMessageId != null &&
    Number.isFinite(oldMessageId) &&
    oldMessageId > 0

  let result: Awaited<ReturnType<NonNullable<typeof adapter.send>>>
  if (canEdit) {
    result = await adapter.edit(
      { userId: row.recipient_id, chatId },
      oldMessageId,
      row.text,
      { timeoutMs, replyMarkup }
    )
    if (!result.ok && /message is not modified/i.test(result.error ?? '')) {
      await client
        .from('notification_outbox')
        .update({
          status: 'sent',
          attempts,
          sent_at: new Date().toISOString(),
          last_error: null,
        } as never)
        .eq('id', row.id)
      return { status: 'sent' }
    }
    if (!result.ok) {
      // Deleted/too-old message: send a fresh one and store its new id.
      result = await adapter.send(
        { userId: row.recipient_id, chatId },
        row.text,
        { timeoutMs, replyMarkup }
      )
    }
  } else {
    result = await adapter.send(
      { userId: row.recipient_id, chatId },
      row.text,
      { timeoutMs, replyMarkup }
    )
  }

  if (result.ok) {
    const newMessageId = result.messageId ?? oldMessageId
    if (newMessageId != null && Number.isFinite(newMessageId)) {
      await storeTelegramMessageId(client, row.id, chatId, newMessageId, attempts)
    } else {
      await client
        .from('notification_outbox')
        .update({
          status: 'sent',
          attempts,
          sent_at: new Date().toISOString(),
          last_error: null,
        } as never)
        .eq('id', row.id)
    }
    // Mirror the last message id on the report row when the columns exist.
    if (newMessageId != null && row.project_id && isRichDailyReportRow(row)) {
      const reportDate = row.dedupe_key?.split(':').at(-1)
      if (reportDate) {
        try {
          await client
            .from('daily_reports')
            .update({
              telegram_message_id: newMessageId,
              telegram_chat_id: chatId,
            } as never)
            .eq('project_id', row.project_id)
            .eq('report_date', reportDate)
        } catch {
          /* columns optional until migration 128 */
        }
      }
    }
    return { status: 'sent' }
  }

  const status: OutboxStatus = attempts >= MAX_OUTBOX_ATTEMPTS ? 'failed' : 'pending'
  await client
    .from('notification_outbox')
    .update({
      status,
      attempts,
      last_error: result.disableConnection
        ? 'recipient blocked the bot'
        : (result.error ?? 'send failed'),
    } as never)
    .eq('id', row.id)
  if (result.disableConnection) {
    await client
      .from('user_notification_connections')
      .update({ notifications_enabled: false })
      .eq('user_id', row.recipient_id)
      .eq('channel', row.channel)
  }
  return { status, error: result.error }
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
  options?: { budgetMs?: number; dedupePrefix?: string; dedupeKey?: string }
): Promise<OutboxRunResult> {
  let query = client
    .from('notification_outbox')
    .select(
      'id, recipient_id, channel, event_type, project_id, text, link, attempts, dedupe_key, telegram_chat_id, telegram_message_id, reply_markup'
    )
    .eq('status', 'pending')
    .lt('attempts', MAX_OUTBOX_ATTEMPTS)

  if (options?.dedupeKey) {
    query = query.eq('dedupe_key', options.dedupeKey)
  } else if (options?.dedupePrefix) {
    query = query.like('dedupe_key', `${options.dedupePrefix}%`)
  }

  const { data, error } = await query.order('created_at', { ascending: true }).limit(limit)
  if (error && /reply_markup|telegram_chat_id|telegram_message_id|schema cache/i.test(error.message)) {
    const fallbackQuery = client
      .from('notification_outbox')
      .select(
        'id, recipient_id, channel, event_type, project_id, text, link, attempts, dedupe_key, telegram_chat_id, telegram_message_id'
      )
      .eq('status', 'pending')
      .lt('attempts', MAX_OUTBOX_ATTEMPTS)
    let fallback = fallbackQuery
    if (options?.dedupeKey) fallback = fallback.eq('dedupe_key', options.dedupeKey)
    else if (options?.dedupePrefix) fallback = fallback.like('dedupe_key', `${options.dedupePrefix}%`)
    const fallbackResult = await fallback.order('created_at', { ascending: true }).limit(limit)
    fallbackResult.data = fallbackResult.data ?? []
    return runPendingRows(client, (fallbackResult.data ?? []) as PendingRow[], options, limit)
  }
  const rows = (data ?? []) as PendingRow[]
  return runPendingRows(client, rows, options, limit)
}

async function runPendingRows(
  client: SupabaseClient,
  rows: PendingRow[],
  options?: { budgetMs?: number; dedupePrefix?: string; dedupeKey?: string },
  _limit = 40
): Promise<OutboxRunResult> {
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
      const outcome = await sendPendingRow(
        client,
        row,
        Math.min(5_000, remainingMs)
      )
      const status = outcome.status
      if (status === 'sent') counts.sent += 1
      else if (status === 'failed') {
        counts.failed += 1
        if (outcome.error) {
          try {
            const { sendAlert } = await import('@/shared/lib/monitoring/alert')
            sendAlert({
              severity: 'warning',
              source: 'telegram-outbox',
              title: 'ارسال پیام تلگرام ناموفق بود',
              details: outcome.error.slice(0, 300),
              projectId: row.project_id ?? undefined,
              dedupeKey: 'telegram:daily-report:send-failed',
            })
          } catch {
            /* monitoring optional */
          }
        }
      }
    }
  }

  const workers = Math.min(NOTIFY_CONCURRENCY, rows.length)
  await Promise.all(Array.from({ length: workers }, work))

  return {
    ...counts,
    remaining: rows.length - counts.sent - counts.failed,
  }
}
