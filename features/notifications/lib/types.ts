/**
 * @file features/notifications/lib/types.ts
 * @purpose انواع مشترک سامانهٔ اعلان (کانال، اتصال، قانون، صف)
 * @safe-to-edit YES
 * @affects اعلان‌های تلگرام و پنل ادمین
 * @depends-on nothing
 */

export type NotificationChannel = 'telegram'

export type NotificationEventType =
  | 'daily_report'
  | 'purchase_request'
  | 'safety_report'
  | 'login'
  | 'broadcast'

export type OutboxStatus = 'pending' | 'sent' | 'failed'

export interface NotificationConnection {
  id: string
  user_id: string
  channel: NotificationChannel
  chat_id: string | null
  username: string | null
  notifications_enabled: boolean
  preferences: Record<string, boolean>
  connected_at: string | null
}

export interface NotificationRule {
  id: string
  event_type: string
  role: string
  project_id: string | null
  is_active: boolean
}

export interface OutboxRow {
  id: string
  recipient_id: string
  channel: NotificationChannel
  event_type: string
  project_id: string | null
  text: string
  link: string | null
  status: OutboxStatus
  attempts: number
  last_error: string | null
  created_at: string
  sent_at: string | null
  telegram_chat_id?: string | null
  telegram_message_id?: number | null
}

export interface DeliveryResult {
  ok: boolean
  skipped: boolean
  error?: string
  /** True when the channel says this recipient can no longer be reached (e.g. bot blocked). */
  disableConnection?: boolean
  /** Telegram message id when the channel returned one (for later edits). */
  messageId?: number
}

export interface NotificationTarget {
  userId: string
  chatId: string | null
}
