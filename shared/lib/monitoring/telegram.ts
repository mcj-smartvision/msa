/**
 * @file shared/lib/monitoring/telegram.ts
 * @purpose ارسال پیام به ربات تلگرام مستقل پشتیبانی فنی (توکن جدا از ربات گزارش‌ها)
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/config
 */

import { monitorBotToken, monitorChatId, MONITOR_CONFIG } from './config'

const TELEGRAM_API = 'https://api.telegram.org'

export interface MonitorTelegramResult {
  ok: boolean
  error?: string
}

/**
 * Send a message to the monitor chat. Never throws. Times out after 3s.
 * Returns ok:false on failure; caller must NOT retry via this service.
 */
export async function sendMonitorMessage(
  text: string,
  options?: { disableNotification?: boolean; timeoutMs?: number }
): Promise<MonitorTelegramResult> {
  const token = monitorBotToken()
  const chatId = monitorChatId()
  if (!token || !chatId) {
    return { ok: false, error: 'monitor bot not configured' }
  }

  // Never leak token in logs
  try {
    const res = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        disable_notification: options?.disableNotification ?? false,
      }),
      signal: AbortSignal.timeout(options?.timeoutMs ?? MONITOR_CONFIG.telegramTimeoutMs),
    })
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string }
    if (!res.ok || body.ok !== true) {
      const err = body.description || `Telegram HTTP ${res.status}`
      // Log without token
      console.error('[monitoring/telegram] send failed:', err)
      return { ok: false, error: err }
    }
    return { ok: true }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Telegram request failed'
    console.error('[monitoring/telegram] send error:', msg)
    return { ok: false, error: msg }
  }
}
