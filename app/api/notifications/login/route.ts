/**
 * @file app/api/notifications/login/route.ts
 * @purpose اعلان ورود موفق — به خود کاربر و (اختیاری) به ادمین‌ها
 * @safe-to-edit CAREFUL
 * @affects اعلان ورود
 * @depends-on shared/lib/supabase/server, shared/lib/supabase/service, features/notifications/lib/notify
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { deliverToUser, isAdminLoginAlertsEnabled, notifyAdmins } from '@/features/notifications/lib/notify'
import { getProfileSummary } from '@/features/notifications/lib/recipients'
import { loginAdminMessage, loginMessage } from '@/features/notifications/lib/templates'

export async function POST() {
  try {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false }, { status: 401 })

    // Telegram is optional: no token, no work, no error.
    if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) {
      return NextResponse.json({ ok: true, skipped: true })
    }

    const service = createServiceClient()
    const now = Date.now()
    const minute = Math.floor(now / 60_000)

    await deliverToUser(service, user.id, {
      eventType: 'login',
      text: loginMessage(now),
      dedupeKey: `login:${user.id}:${minute}`,
    })

    if (await isAdminLoginAlertsEnabled(service)) {
      const summary = await getProfileSummary(service, user.id)
      await notifyAdmins(
        service,
        loginAdminMessage(summary?.fullName ?? user.email ?? 'عضو', summary?.roleLabel ?? 'عضو', now),
        { eventType: 'login', dedupeKey: `login-admin:${user.id}:${minute}` }
      )
    }

    return NextResponse.json({ ok: true })
  } catch {
    // Never break the login flow.
    return NextResponse.json({ ok: true })
  }
}
