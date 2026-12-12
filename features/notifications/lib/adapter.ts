/**
 * @file features/notifications/lib/adapter.ts
 * @purpose لایهٔ انتزاعی کانال ارسال — افزودن کانال جدید فقط یک فایل است
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on features/notifications/lib/telegram, features/notifications/lib/types
 */

import { editTelegramMessage, sendTelegramMessage } from '@/features/notifications/lib/telegram'
import type {
  DeliveryResult,
  NotificationChannel,
  NotificationTarget,
} from '@/features/notifications/lib/types'

export interface NotificationAdapter {
  channel: NotificationChannel
  label: string
  send(
    target: NotificationTarget,
    text: string,
    options?: { timeoutMs?: number; replyMarkup?: unknown }
  ): Promise<DeliveryResult>
  edit?(
    target: NotificationTarget,
    messageId: number,
    text: string,
    options?: { timeoutMs?: number; replyMarkup?: unknown }
  ): Promise<DeliveryResult>
}

const telegramAdapter: NotificationAdapter = {
  channel: 'telegram',
  label: 'تلگرام',
  async send(target, text, options) {
    if (!target.chatId) {
      return { ok: false, skipped: true, error: 'not connected' }
    }
    const result = await sendTelegramMessage(target.chatId, text, {
      timeoutMs: options?.timeoutMs,
      replyMarkup: options?.replyMarkup,
    })
    if (result.ok) {
      const sent = result.result as { message_id?: unknown } | null
      const messageId = sent?.message_id != null ? Number(sent.message_id) : undefined
      return {
        ok: true,
        skipped: false,
        ...(messageId != null && Number.isFinite(messageId) ? { messageId } : {}),
      }
    }
    const failed = result as { error: string; blocked?: boolean }
    return {
      ok: false,
      skipped: false,
      error: failed.error,
      disableConnection: failed.blocked === true,
    }
  },
  async edit(target, messageId, text, options) {
    if (!target.chatId) {
      return { ok: false, skipped: true, error: 'not connected' }
    }
    const result = await editTelegramMessage(target.chatId, messageId, text, {
      timeoutMs: options?.timeoutMs,
      replyMarkup: options?.replyMarkup,
    })
    if (result.ok) return { ok: true, skipped: false, messageId }
    const failed = result as { error: string; blocked?: boolean }
    return {
      ok: false,
      skipped: false,
      error: failed.error,
      disableConnection: failed.blocked === true,
    }
  },
}

/**
 * Channel registry. To add another channel (e.g. Bale), create
 * features/notifications/lib/<channel>.ts, implement NotificationAdapter,
 * register it here, and add the channel to the SQL CHECK constraint.
 */
const adapters: Partial<Record<NotificationChannel, NotificationAdapter>> = {
  telegram: telegramAdapter,
}

export function getAdapter(channel: NotificationChannel): NotificationAdapter | null {
  return adapters[channel] ?? null
}
