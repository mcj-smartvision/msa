/**
 * @file app/api/telegram/webhook/route.ts
 * @purpose وبهوک ربات تلگرام: /start، تأیید/انصراف، /stop
 * @safe-to-edit CAREFUL
 * @affects اتصال تلگرام اعضا
 * @depends-on shared/lib/supabase/service, features/notifications/lib/*
 */

import { createHash, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { WEBHOOK_RATE_LIMIT } from '@/features/notifications/lib/config'
import { getProfileSummary } from '@/features/notifications/lib/recipients'
import {
  answerCallbackQuery,
  escapeTelegramHtml,
  sendTelegramMessage,
  telegramWebhookSecret,
} from '@/features/notifications/lib/telegram'

export const runtime = 'nodejs'

/** In-memory flood guard. A serverless instance is short-lived, which is fine for abuse control. */
const rateBuckets = new Map<string, number[]>()

function isRateLimited(key: string): boolean {
  const now = Date.now()
  const windowStart = now - WEBHOOK_RATE_LIMIT.windowMs
  const hits = (rateBuckets.get(key) ?? []).filter((t) => t > windowStart)
  hits.push(now)
  rateBuckets.set(key, hits)
  if (rateBuckets.size > 2000) rateBuckets.clear()
  return hits.length > WEBHOOK_RATE_LIMIT.max
}

function secretMatches(header: string | null): boolean {
  const expected = telegramWebhookSecret()
  if (!expected || !header) return false
  const a = createHash('sha256').update(header).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

type TelegramUser = { id: number; username?: string; first_name?: string }

type TelegramUpdate = {
  message?: {
    chat?: { id: number; type?: string }
    from?: TelegramUser
    text?: string
  }
  callback_query?: {
    id: string
    from?: TelegramUser
    data?: string
    message?: { chat?: { id: number } }
  }
}

/** Telegram sends updates with POST only. A browser opening this path gets 405. */
export async function GET() {
  return NextResponse.json(
    { ok: false, error: 'method_not_allowed', hint: 'Telegram calls this path with POST only.' },
    { status: 405, headers: { Allow: 'POST' } }
  )
}

export async function POST(request: NextRequest) {
  const header = request.headers.get('x-telegram-bot-api-secret-token')
  if (!secretMatches(header)) {
    const expected = telegramWebhookSecret()
    console.error(
      '[telegram/webhook] 401: secret mismatch',
      JSON.stringify({ secretConfigured: Boolean(expected), headerPresent: Boolean(header) })
    )
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }

  let update: TelegramUpdate
  try {
    update = (await request.json()) as TelegramUpdate
  } catch (error) {
    console.error('[telegram/webhook] bad JSON body:', error)
    return NextResponse.json({ ok: true })
  }

  try {
    if (update.callback_query) {
      await handleCallback(update.callback_query)
    } else if (update.message?.text) {
      await handleMessage(update.message)
    }
  } catch (error) {
    // Always answer 200. Telegram retries hard on 5xx and would loop forever.
    console.error('[telegram/webhook] handler failed:', error)
  }

  // Telegram only needs 200 OK.
  return NextResponse.json({ ok: true })
}

async function handleMessage(message: NonNullable<TelegramUpdate['message']>) {
  const chatId = message.chat?.id
  const text = (message.text ?? '').trim()
  if (!chatId) return
  if (isRateLimited(String(chatId))) return

  if (text === '/start' || text.startsWith('/start ')) {
    const code = text.split(/\s+/)[1] ?? ''
    if (!code) {
      await sendTelegramMessage(
        chatId,
        'سلام 👋\nبرای اتصال حساب، از صفحهٔ پروفایل در سامانهٔ MSA دکمهٔ «اتصال تلگرام» را بزنید و لینک شخصی را باز کنید.'
      )
      return
    }
    await handleStart(chatId, message.from, code)
    return
  }

  if (text === '/stop') {
    const service = createServiceClient()
    const { data } = await service
      .from('user_notification_connections')
      .select('id')
      .eq('channel', 'telegram')
      .eq('chat_id', String(chatId))
      .maybeSingle()
    if (data?.id) {
      await service
        .from('user_notification_connections')
        .update({ notifications_enabled: false })
        .eq('id', data.id)
      await sendTelegramMessage(chatId, 'اتصال اعلان‌های شما غیرفعال شد. برای فعال‌سازی دوباره از پروفایل سامانه اقدام کنید.')
    } else {
      await sendTelegramMessage(chatId, 'حساب شما به این ربات وصل نیست.')
    }
    return
  }

  await sendTelegramMessage(
    chatId,
    'پیام شما دریافت شد. این ربات فقط برای اعلان‌های MSA است.\nبرای اتصال حساب، از صفحهٔ پروفایل سامانه لینک شخصی بگیرید.'
  )
}

async function handleStart(chatId: number, from: TelegramUser | undefined, code: string) {
  const service = createServiceClient()
  const { data: row } = await service
    .from('telegram_connect_codes')
    .select('id, user_id, expires_at, used_at')
    .eq('code', code)
    .maybeSingle()

  if (!row) {
    await sendTelegramMessage(chatId, 'این لینک معتبر نیست. از پروفایل سامانه لینک تازه بگیرید.')
    return
  }

  const codeRow = row as { id: string; user_id: string; expires_at: string; used_at: string | null }
  if (codeRow.used_at) {
    await sendTelegramMessage(chatId, 'این لینک قبلاً استفاده شده است. از پروفایل سامانه لینک تازه بگیرید.')
    return
  }
  if (new Date(codeRow.expires_at).getTime() < Date.now()) {
    await sendTelegramMessage(chatId, 'این لینک منقضی شده است. از پروفایل سامانه لینک تازه بگیرید.')
    return
  }

  await service
    .from('telegram_connect_codes')
    .update({
      pending_chat_id: String(chatId),
      pending_username: from?.username ?? null,
    })
    .eq('id', codeRow.id)

  const summary = await getProfileSummary(service, codeRow.user_id)
  const name = summary?.fullName ?? 'عضو'
  const role = summary?.roleLabel ?? 'عضو'

  await sendTelegramMessage(
    chatId,
    `می‌خواهید حساب <b>${escapeTelegramHtml(name)}</b> (${escapeTelegramHtml(role)}) در MSA را به این تلگرام وصل کنید؟`,
    {
      replyMarkup: {
        inline_keyboard: [
          [
            { text: '✅ تأیید', callback_data: `tg:ok:${codeRow.id}` },
            { text: '❌ انصراف', callback_data: `tg:no:${codeRow.id}` },
          ],
        ],
      },
    }
  )
}

async function handleCallback(query: NonNullable<TelegramUpdate['callback_query']>) {
  if (isRateLimited(String(query.from?.id ?? 'cb'))) {
    await answerCallbackQuery(query.id)
    return
  }

  const data = query.data ?? ''
  const match = /^tg:(ok|no):([0-9a-f-]{36})$/.exec(data)
  const chatId = query.message?.chat?.id
  if (!match || !chatId) {
    await answerCallbackQuery(query.id)
    return
  }

  const action = match[1]
  const codeId = match[2]
  const service = createServiceClient()

  const { data: row } = await service
    .from('telegram_connect_codes')
    .select('id, user_id, expires_at, used_at, pending_chat_id')
    .eq('id', codeId)
    .maybeSingle()

  const codeRow = row as
    | { id: string; user_id: string; expires_at: string; used_at: string | null; pending_chat_id: string | null }
    | null

  if (!codeRow || codeRow.used_at || codeRow.pending_chat_id !== String(chatId)) {
    await answerCallbackQuery(query.id, 'این درخواست معتبر نیست.')
    return
  }
  if (new Date(codeRow.expires_at).getTime() < Date.now()) {
    await answerCallbackQuery(query.id, 'لینک منقضی شده است.')
    return
  }

  if (action === 'no') {
    await service.from('telegram_connect_codes').update({ used_at: new Date().toISOString() }).eq('id', codeRow.id)
    await answerCallbackQuery(query.id, 'لغو شد.')
    await sendTelegramMessage(chatId, 'اتصال لغو شد.')
    return
  }

  const now = new Date().toISOString()
  const { error } = await service.from('user_notification_connections').upsert(
    {
      user_id: codeRow.user_id,
      channel: 'telegram',
      chat_id: String(chatId),
      username: query.from?.username ?? null,
      notifications_enabled: true,
      connected_at: now,
    },
    { onConflict: 'user_id,channel' }
  )

  if (error) {
    await answerCallbackQuery(query.id, 'ثبت اتصال ناموفق بود.')
    await sendTelegramMessage(chatId, 'ثبت اتصال ناموفق بود. کمی بعد دوباره تلاش کنید.')
    return
  }

  await service.from('telegram_connect_codes').update({ used_at: now }).eq('id', codeRow.id)
  await answerCallbackQuery(query.id, 'اتصال انجام شد ✅')
  await sendTelegramMessage(
    chatId,
    '✅ حساب شما به تلگرام وصل شد.\nاز این پس اعلان‌های MSA را همین‌جا دریافت می‌کنید. با /stop می‌توانید قطع کنید.'
  )
}
