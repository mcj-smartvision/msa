/**
 * @file app/api/admin/telegram/set-webhook/route.ts
 * @purpose ثبت webhook ربات با secret_token و خواندن وضعیت آن
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 * @depends-on features/notifications/lib/access, features/notifications/lib/telegram, features/notifications/lib/templates
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { getAdminUser } from '@/features/notifications/lib/access'
import {
  getTelegramWebhookInfo,
  setTelegramWebhook,
  telegramToken,
  telegramWebhookSecret,
} from '@/features/notifications/lib/telegram'
import { appBaseUrl } from '@/features/notifications/lib/templates'

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    if (!telegramToken()) {
      return NextResponse.json({ error: 'TELEGRAM_BOT_TOKEN تنظیم نشده است.' }, { status: 400 })
    }

    const secret = telegramWebhookSecret()
    if (!secret) {
      return NextResponse.json(
        { error: 'TELEGRAM_WEBHOOK_SECRET تنظیم نشده است.' },
        { status: 400 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as { url?: string }
    const url = (body.url?.trim() || `${appBaseUrl()}/api/telegram/webhook`).replace(/\/+$/, '')

    const result = await setTelegramWebhook(url, secret)
    if (!result.ok) {
      const failed = result as { error: string; status?: number }
      console.error('[telegram/set-webhook] setWebhook failed:', failed.error)
      return NextResponse.json({ error: failed.error, status: failed.status }, { status: 502 })
    }

    // Read back at once, so the panel shows what Telegram really stores.
    const info = await getTelegramWebhookInfo()
    const live = info.ok ? info.result : null
    const infoError = info.ok ? null : (info as { error: string }).error
    if (infoError) console.error('[telegram/set-webhook] getWebhookInfo failed:', infoError)

    return NextResponse.json({
      ok: true,
      url,
      info: live
        ? {
            url: live.url ?? '',
            pendingUpdateCount: live.pending_update_count ?? 0,
            lastErrorMessage: live.last_error_message ?? null,
            lastErrorDate: live.last_error_date ?? null,
          }
        : null,
      infoError,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'setWebhook failed'
    console.error('[telegram/set-webhook]', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
