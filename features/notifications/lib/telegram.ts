/**
 * @file features/notifications/lib/telegram.ts
 * @purpose تماس با Bot API تلگرام — توکن فقط از متغیر محیطی
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on nothing
 */

const TELEGRAM_API = 'https://api.telegram.org'

export function telegramToken(): string {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() ?? ''
}

export function telegramBotUsername(): string {
  return (process.env.TELEGRAM_BOT_USERNAME ?? '').replace(/^@/, '').trim()
}

export function telegramWebhookSecret(): string {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? ''
}

export function telegramConfigured(): boolean {
  return Boolean(telegramToken() && telegramBotUsername())
}

export type TelegramResult<T = unknown> =
  | { ok: true; result: T }
  | { ok: false; error: string; status?: number; blocked?: boolean }

export async function callTelegram<T = unknown>(
  method: string,
  payload: Record<string, unknown> = {},
  options?: { timeoutMs?: number }
): Promise<TelegramResult<T>> {
  const token = telegramToken()
  if (!token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not set' }
  }

  try {
    const res = await fetch(`${TELEGRAM_API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options?.timeoutMs ?? 8_000),
    })
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      result?: T
      description?: string
      error_code?: number
    }
    if (!res.ok || body.ok !== true) {
      const error = body.description || `Telegram HTTP ${res.status}`
      return { ok: false, error, status: res.status, blocked: res.status === 403 }
    }
    return { ok: true, result: body.result as T }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Telegram request failed',
    }
  }
}

export async function sendTelegramMessage(
  chatId: string | number,
  text: string,
  options?: { replyMarkup?: unknown; disablePreview?: boolean; timeoutMs?: number }
): Promise<TelegramResult> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: options?.disablePreview ?? false,
  }
  if (options?.replyMarkup) payload.reply_markup = options.replyMarkup
  return callTelegram('sendMessage', payload, { timeoutMs: options?.timeoutMs })
}

export async function editTelegramMessage(
  chatId: string | number,
  messageId: number,
  text: string,
  options?: { replyMarkup?: unknown; timeoutMs?: number }
): Promise<TelegramResult> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
  }
  if (options?.replyMarkup) payload.reply_markup = options.replyMarkup
  return callTelegram('editMessageText', payload, { timeoutMs: options?.timeoutMs })
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void> {
  await callTelegram('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  })
}

export async function setTelegramWebhook(url: string, secret: string): Promise<TelegramResult> {
  return callTelegram('setWebhook', {
    url,
    secret_token: secret,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: false,
  })
}

export async function deleteTelegramWebhook(): Promise<TelegramResult> {
  return callTelegram('deleteWebhook', {})
}

/** Live webhook state from Telegram. Used by the admin health check. */
export interface TelegramWebhookInfo {
  url: string
  pending_update_count: number
  last_error_message?: string
  last_error_date?: number
  allowed_updates?: string[]
  ip_address?: string
}

export async function getTelegramWebhookInfo(
  options?: { timeoutMs?: number }
): Promise<TelegramResult<TelegramWebhookInfo>> {
  return callTelegram<TelegramWebhookInfo>('getWebhookInfo', {}, { timeoutMs: options?.timeoutMs ?? 6_000 })
}

/** Escape user text before sending with parse_mode=HTML. */
export function escapeTelegramHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
