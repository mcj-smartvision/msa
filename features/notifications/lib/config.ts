/**
 * @file features/notifications/lib/config.ts
 * @purpose پیکربندی رویدادها، برچسب‌ها و قوانین پیش‌فرض اعلان
 * @safe-to-edit YES
 * @affects اعلان‌های تلگرام و پنل ادمین
 * @depends-on features/notifications/lib/types
 */

import type { NotificationEventType } from '@/features/notifications/lib/types'

export const NOTIFICATION_EVENTS: Record<NotificationEventType, string> = {
  daily_report: 'گزارش روزانهٔ کارگاه',
  purchase_request: 'درخواست خرید',
  safety_report: 'گزارش ایمنی',
  login: 'ورود به حساب',
  broadcast: 'پیام همگانی',
}

export const NOTIFICATION_EVENT_KEYS = Object.keys(NOTIFICATION_EVENTS) as NotificationEventType[]

export function eventLabel(key: string): string {
  return NOTIFICATION_EVENTS[key as NotificationEventType] ?? key
}

/** Per-user switches shown on the profile page. */
export const USER_PREFERENCE_EVENTS: NotificationEventType[] = [
  'daily_report',
  'purchase_request',
  'safety_report',
  'login',
  'broadcast',
]

export const DEFAULT_NOTIFICATION_RULES: Array<{
  event_type: NotificationEventType
  role: string
}> = [
  { event_type: 'daily_report', role: 'project_manager' },
  { event_type: 'daily_report', role: 'technical_office' },
  { event_type: 'purchase_request', role: 'procurement_officer' },
  { event_type: 'purchase_request', role: 'project_manager' },
  { event_type: 'safety_report', role: 'hse_officer' },
  { event_type: 'safety_report', role: 'project_manager' },
]

export const NOTIFICATION_ROLES: Array<{ key: string; label: string }> = [
  { key: 'project_manager', label: 'مدیر پروژه' },
  { key: 'site_supervisor', label: 'سرپرست کارگاه' },
  { key: 'technical_office', label: 'دفتر فنی' },
  { key: 'storekeeper', label: 'انباردار' },
  { key: 'procurement_officer', label: 'تدارکات' },
  { key: 'qa_qc_inspector', label: 'بازرس کنترل کیفیت' },
  { key: 'hse_officer', label: 'مسئول ایمنی' },
  { key: 'security', label: 'حراست' },
  { key: 'client', label: 'کارفرما' },
  { key: 'project_accountant', label: 'حسابدار پروژه' },
]

export function roleLabel(key: string): string {
  return NOTIFICATION_ROLES.find((role) => role.key === key)?.label ?? key
}

/** Max delivery attempts before an outbox row is marked failed. */
export const MAX_OUTBOX_ATTEMPTS = 5

/**
 * Total time one request may spend on notifications (ms). Whatever is not
 * sent in time stays `pending` in the outbox and the cron retries it.
 */
export const NOTIFY_TIME_BUDGET_MS = 2_000

/** Timeout for one channel send inside a request (ms). */
export const NOTIFY_SEND_TIMEOUT_MS = 1_200

/** Max parallel sends for one event. */
export const NOTIFY_CONCURRENCY = 6

/**
 * Time one cron outbox run may spend on sending (ms). Rows that are not
 * reached stay `pending` and the next run picks them up.
 */
export const OUTBOX_RUN_BUDGET_MS = 8_000

/**
 * Time one broadcast request may spend on sending (ms). All other rows are
 * already queued, so the cron sends them later.
 */
export const BROADCAST_SEND_BUDGET_MS = 8_000

/** Webhook flood guard: at most this many updates per chat in the window. */
export const WEBHOOK_RATE_LIMIT = { max: 12, windowMs: 60_000 }
