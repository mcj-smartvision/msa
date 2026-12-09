/**
 * @file app/api/telegram/preferences/route.ts
 * @purpose روشن/خاموش کردن اعلان‌ها و هر نوع رویداد
 * @safe-to-edit CAREFUL
 * @affects اتصال تلگرام
 * @depends-on shared/lib/supabase/server, features/notifications/lib/config
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { USER_PREFERENCE_EVENTS } from '@/features/notifications/lib/config'

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      notificationsEnabled?: boolean
      preferences?: Record<string, boolean>
    }

    const patch: Record<string, unknown> = {}
    if (typeof body.notificationsEnabled === 'boolean') {
      patch.notifications_enabled = body.notificationsEnabled
    }

    if (body.preferences && typeof body.preferences === 'object') {
      const clean: Record<string, boolean> = {}
      for (const key of USER_PREFERENCE_EVENTS) {
        if (typeof body.preferences[key] === 'boolean') clean[key] = body.preferences[key]
      }
      const { data: current } = await supabase
        .from('user_notification_connections')
        .select('preferences')
        .eq('user_id', user.id)
        .eq('channel', 'telegram')
        .maybeSingle()
      patch.preferences = {
        ...((current as { preferences?: Record<string, boolean> } | null)?.preferences ?? {}),
        ...clean,
      }
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'no changes' }, { status: 400 })
    }

    const { error } = await supabase
      .from('user_notification_connections')
      .update(patch)
      .eq('user_id', user.id)
      .eq('channel', 'telegram')

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'save failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
