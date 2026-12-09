/**
 * @file features/notifications/lib/invites.ts
 * @purpose ساخت کد یکبارمصرف و لینک شخصی اتصال تلگرام
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on features/notifications/lib/telegram, shared/lib/email/send
 */

import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { sendEmail } from '@/shared/lib/email/send'
import { telegramBotUsername, telegramConfigured } from '@/features/notifications/lib/telegram'

export const CODE_TTL_MINUTES = 10

/** 24-char unguessable token (base64url), inside Telegram's 64-char start limit. */
function generateCode(): string {
  return randomBytes(18).toString('base64url')
}

export function buildConnectLink(code: string): string {
  const bot = telegramBotUsername()
  return `https://t.me/${bot}?start=${encodeURIComponent(code)}`
}

export interface ConnectCode {
  code: string
  link: string
  expiresAt: string
}

/**
 * Create a fresh one-time code for one user. Older unused codes for the same
 * user are removed so only the newest link works.
 */
export async function createConnectCode(
  client: SupabaseClient,
  userId: string
): Promise<ConnectCode> {
  if (!telegramConfigured()) {
    throw new Error('ربات تلگرام پیکربندی نشده است (TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_USERNAME).')
  }

  await client
    .from('telegram_connect_codes')
    .delete()
    .eq('user_id', userId)
    .is('used_at', null)

  const code = generateCode()
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString()

  const { error } = await client.from('telegram_connect_codes').insert({
    user_id: userId,
    code,
    expires_at: expiresAt,
  })
  if (error) throw new Error(error.message)

  return { code, link: buildConnectLink(code), expiresAt }
}

export function inviteEmailBody(input: {
  name: string
  link: string
  expiresMinutes?: number
}): { subject: string; text: string } {
  const minutes = input.expiresMinutes ?? CODE_TTL_MINUTES
  return {
    subject: 'دعوت به اتصال تلگرام MSA',
    text: [
      `${input.name} عزیز،`,
      '',
      'برای دریافت اعلان‌های MSA در تلگرام، روی لینک شخصی زیر بزنید و اتصال را تأیید کنید.',
      input.link,
      '',
      `این لینک یک‌بارمصرف است و ${minutes} دقیقه اعتبار دارد.`,
      'اگر درخواست شما نبود، این پیام را نادیده بگیرید.',
      '',
      'تیم MSA',
    ].join('\n'),
  }
}

export async function sendInviteEmail(
  to: string,
  name: string,
  link: string
): Promise<{ ok: boolean; error?: string }> {
  const body = inviteEmailBody({ name, link })
  const result = await sendEmail({ to, subject: body.subject, text: body.text })
  if (result.ok) return { ok: true }
  return { ok: false, error: (result as { error?: string }).error }
}
