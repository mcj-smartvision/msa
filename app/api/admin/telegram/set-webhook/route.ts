/**
 * @file app/api/admin/telegram/set-webhook/route.ts
 * @purpose ثبت webhook ربات با secret_token
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 * @depends-on features/notifications/lib/access, features/notifications/lib/telegram, features/notifications/lib/templates
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { getAdminUser } from '@/features/notifications/lib/access'
import { setTelegramWebhook, telegramWebhookSecret } from '@/features/notifications/lib/telegram'
import { appBaseUrl } from '@/features/notifications/lib/templates'

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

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
      return NextResponse.json({ error: failed.error, status: failed.status }, { status: 502 })
    }
    return NextResponse.json({ ok: true, url })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'setWebhook failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
