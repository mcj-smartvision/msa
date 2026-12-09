/**
 * @file app/api/admin/notification-settings/route.ts
 * @purpose تنظیم اعلان ورود اعضا برای ادمین
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین اعلان‌ها
 * @depends-on features/notifications/lib/access
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'

const KEY = 'admin_login_alerts'

export async function GET() {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const service = createServiceClient()
    const { data } = await service.from('app_settings').select('value').eq('key', KEY).maybeSingle()
    return NextResponse.json({ enabled: Boolean((data?.value as { enabled?: boolean } | null)?.enabled) })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'load failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const body = (await request.json().catch(() => ({}))) as { enabled?: boolean }
    if (typeof body.enabled !== 'boolean') {
      return NextResponse.json({ error: 'enabled لازم است' }, { status: 400 })
    }

    const service = createServiceClient()
    const { error } = await service
      .from('app_settings')
      .upsert({ key: KEY, value: { enabled: body.enabled } }, { onConflict: 'key' })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true, enabled: body.enabled })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'save failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
