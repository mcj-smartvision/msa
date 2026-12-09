/**
 * @file app/api/telegram/connect/route.ts
 * @purpose ساخت کد یکبارمصرف و لینک شخصی اتصال تلگرام
 * @safe-to-edit CAREFUL
 * @affects اتصال تلگرام
 * @depends-on shared/lib/supabase/server, shared/lib/supabase/service, features/notifications/lib/invites
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { createConnectCode } from '@/features/notifications/lib/invites'
import { telegramBotUsername, telegramConfigured } from '@/features/notifications/lib/telegram'

export async function POST() {
  try {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    if (!telegramConfigured()) {
      return NextResponse.json(
        { error: 'ربات تلگرام پیکربندی نشده است.', code: 'NOT_CONFIGURED' },
        { status: 503 }
      )
    }

    const service = createServiceClient()
    const { code, link, expiresAt } = await createConnectCode(service, user.id)
    return NextResponse.json({
      ok: true,
      code,
      link,
      expiresAt,
      botUsername: telegramBotUsername(),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ساخت لینک اتصال ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
