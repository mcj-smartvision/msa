/**
 * @file features/notifications/lib/notify.ts
 * @purpose API مشترک اعلان: deliverToUser / notifyEvent / notifyAdmins
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on features/notifications/lib/outbox, features/notifications/lib/recipients, features/notifications/lib/config
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  DEFAULT_NOTIFICATION_RULES,
  NOTIFY_CONCURRENCY,
  NOTIFY_SEND_TIMEOUT_MS,
  NOTIFY_TIME_BUDGET_MS,
} from '@/features/notifications/lib/config'
import { enqueueAndSend, ensureOutboxRow } from '@/features/notifications/lib/outbox'
import {
  getAdminUserIds,
  getConnection,
  getConnectedRecipients,
  getRoleRecipientIds,
} from '@/features/notifications/lib/recipients'
import type { NotificationEventType } from '@/features/notifications/lib/types'

export type DeliveryOutcome = 'sent' | 'skipped' | 'failed'

export interface NotifyInput {
  eventType: NotificationEventType | string
  text: string
  link?: string | null
  projectId?: string | null
  dedupeKey?: string | null
  replyMarkup?: unknown
  editOnDuplicate?: boolean
}

export interface NotifyEventResult {
  sent: number
  skipped: number
  failed: number
}

function emptyCounts(): NotifyEventResult {
  return { sent: 0, skipped: 0, failed: 0 }
}

/**
 * Run `task`, but never wait longer than `ms`. A late task keeps running in
 * the background, so its outbox rows can still go out.
 */
function withinBudget<T>(task: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false
    const finish = (value: T) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(fallback), Math.max(ms, 0))
    ;(timer as { unref?: () => void }).unref?.()
    task.then(finish, () => finish(fallback))
  })
}

/**
 * Send to one user if their channel is connected, enabled and the event is on.
 * A missing connection is a silent skip. Never throws.
 */
export async function deliverToUser(
  client: SupabaseClient,
  userId: string,
  input: NotifyInput,
  options?: { timeoutMs?: number }
): Promise<DeliveryOutcome> {
  try {
    const connection = await getConnection(client, userId)
    if (!connection?.chat_id) return 'skipped'
    if (!connection.notifications_enabled) return 'skipped'
    if (connection.preferences?.[input.eventType] === false) return 'skipped'

    const result = await enqueueAndSend(
      client,
      {
        recipientId: userId,
        chatId: connection.chat_id,
        eventType: String(input.eventType),
        projectId: input.projectId ?? null,
        text: input.text,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ?? null,
        replyMarkup: input.replyMarkup,
        editOnDuplicate: input.editOnDuplicate,
      },
      { timeoutMs: options?.timeoutMs }
    )

    if (result.duplicate) return 'skipped'
    if (result.status === 'sent') return 'sent'
    return result.skipped ? 'skipped' : 'failed'
  } catch {
    return 'failed'
  }
}

/**
 * Send the same event to many users in parallel, with a small worker pool so
 * a long list does not flood the channel API. No send starts after `deadline`,
 * and each send has its own short timeout.
 */
async function deliverToMany(
  client: SupabaseClient,
  userIds: string[],
  input: NotifyInput,
  deadline: number
): Promise<NotifyEventResult> {
  const counts = emptyCounts()
  let cursor = 0

  const runWorker = async (): Promise<void> => {
    while (cursor < userIds.length) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) return
      const userId = userIds[cursor]
      cursor += 1
      const outcome = await deliverToUser(client, userId, input, {
        timeoutMs: Math.min(NOTIFY_SEND_TIMEOUT_MS, remaining),
      })
      counts[outcome] += 1
    }
  }

  const workers = Math.min(NOTIFY_CONCURRENCY, userIds.length)
  await Promise.all(Array.from({ length: workers }, () => runWorker()))
  return counts
}

async function resolveRuleRoles(
  client: SupabaseClient,
  eventType: string,
  projectId: string | null
): Promise<string[]> {
  try {
    let query = client
      .from('notification_rules')
      .select('role')
      .eq('event_type', eventType)
      .eq('is_active', true)
    query = projectId ? query.or(`project_id.eq.${projectId},project_id.is.null`) : query.is('project_id', null)
    const { data, error } = await query
    if (!error && data && data.length > 0) {
      return [...new Set(data.map((row) => String((row as { role: string }).role)))]
    }
  } catch {
    /* table may not exist yet; fall back to defaults */
  }
  return DEFAULT_NOTIFICATION_RULES.filter((r) => r.event_type === eventType).map((r) => r.role)
}

async function fanOutEvent(
  client: SupabaseClient,
  input: NotifyInput & { actorId?: string | null; extraRecipientIds?: string[] }
): Promise<NotifyEventResult> {
  const deadline = Date.now() + NOTIFY_TIME_BUDGET_MS
  try {
    const projectId = input.projectId ?? null
    const roles = await resolveRuleRoles(client, String(input.eventType), projectId)
    const recipients = new Set<string>()

    if (input.actorId) recipients.add(input.actorId)
    for (const id of input.extraRecipientIds ?? []) recipients.add(id)

    if (projectId && roles.length > 0) {
      const roleIds = await Promise.all(
        roles.map((role) =>
          getRoleRecipientIds(client, role, projectId).catch(() => [] as string[])
        )
      )
      for (const ids of roleIds) {
        for (const id of ids) recipients.add(id)
      }
    }

    return await deliverToMany(client, [...recipients], input, deadline)
  } catch {
    /* never break the business flow */
    return emptyCounts()
  }
}

/**
 * Fan out one event to the actor plus every role configured on
 * notification_rules. Recipients are always project members, so a role
 * rule can never reach someone without access to that project.
 *
 * Sends run in parallel and the whole fan-out returns within
 * NOTIFY_TIME_BUDGET_MS, so the caller's save never waits on the channel.
 * A row that misses the budget stays `pending` for the cron retry.
 */
export async function notifyEvent(
  client: SupabaseClient,
  input: NotifyInput & { actorId?: string | null; extraRecipientIds?: string[] }
): Promise<NotifyEventResult> {
  return withinBudget(fanOutEvent(client, input), NOTIFY_TIME_BUDGET_MS, emptyCounts())
}

/**
 * Queue-only fan-out: resolves recipients, writes one outbox row per
 * connected recipient and returns. No Telegram call happens here, so the
 * caller's response never waits on Telegram. The cron (processOutbox)
 * sends the rows, editing the stored message on a re-submit. Never throws.
 */
export async function queueEvent(
  client: SupabaseClient,
  input: NotifyInput & { actorId?: string | null; extraRecipientIds?: string[]; queueTimeoutMs?: number }
): Promise<NotifyEventResult> {
  const counts = emptyCounts()
  try {
    const projectId = input.projectId ?? null
    const roles = await resolveRuleRoles(client, String(input.eventType), projectId)
    const recipients = new Set<string>()
    if (input.actorId) recipients.add(input.actorId)
    for (const id of input.extraRecipientIds ?? []) recipients.add(id)
    if (projectId && roles.length > 0) {
      const roleIds = await Promise.all(
        roles.map((role) => getRoleRecipientIds(client, role, projectId).catch(() => [] as string[]))
      )
      for (const ids of roleIds) for (const id of ids) recipients.add(id)
    }
    if (recipients.size === 0) return counts

    const connected = await getConnectedRecipients(client, [...recipients], String(input.eventType))
    counts.skipped += recipients.size - connected.length

    const queueOne = async (userId: string, chatId: string): Promise<'sent' | 'skipped' | 'failed'> => {
      try {
        // Await the DB write fully: racing processOutbox against a timed-out
        // (but still running) ensureOutboxRow let the sender run before the
        // row existed, and the late write then overwrote the sent state.
        await ensureOutboxRow(client, {
          recipientId: userId,
          chatId,
          eventType: String(input.eventType),
          projectId,
          text: input.text,
          link: input.link ?? null,
          dedupeKey: input.dedupeKey ?? null,
          replyMarkup: input.replyMarkup,
          editOnDuplicate: input.editOnDuplicate,
        })
        counts.sent += 1
        return 'sent'
      } catch {
        counts.failed += 1
        return 'failed'
      }
    }

    let cursor = 0
    const runWorker = async (): Promise<void> => {
      while (cursor < connected.length) {
        const current = connected[cursor]
        cursor += 1
        await queueOne(current.userId, current.chatId)
      }
    }
    const workers = Math.min(NOTIFY_CONCURRENCY, connected.length)
    await Promise.all(Array.from({ length: workers }, () => runWorker()))
    return counts
  } catch {
    return counts
  }
}

/** Send to platform admins (used for the optional admin login watch). */
export async function notifyAdmins(
  client: SupabaseClient,
  text: string,
  options?: Omit<NotifyInput, 'text'>
): Promise<NotifyEventResult> {
  const task = (async (): Promise<NotifyEventResult> => {
    const ids = await getAdminUserIds(client)
    return deliverToMany(
      client,
      ids,
      {
        eventType: options?.eventType ?? 'login',
        text,
        link: options?.link ?? null,
        projectId: options?.projectId ?? null,
        dedupeKey: options?.dedupeKey ?? null,
      },
      Date.now() + NOTIFY_TIME_BUDGET_MS
    )
  })()

  return withinBudget(task, NOTIFY_TIME_BUDGET_MS, emptyCounts())
}

export async function isAdminLoginAlertsEnabled(client: SupabaseClient): Promise<boolean> {
  try {
    const { data } = await client
      .from('app_settings')
      .select('value')
      .eq('key', 'admin_login_alerts')
      .maybeSingle()
    return Boolean((data?.value as { enabled?: boolean } | null)?.enabled)
  } catch {
    return false
  }
}
