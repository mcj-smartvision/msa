/**
 * @file app/api/telegram/disconnect/route.ts
 * @purpose قطع اتصال تلگرام کاربر جاری
 * @safe-to-edit CAREFUL
 * @affects اتصال تلگرام
 * @depends-on shared/lib/supabase/server
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'

export async function POST() {
  try {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    const { error } = await supabase
      .from('user_notification_connections')
      .delete()
      .eq('user_id', user.id)
      .eq('channel', 'telegram')

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'disconnect failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
