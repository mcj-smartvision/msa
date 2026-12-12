/**
 * @file app/api/monitoring/acknowledge/route.ts
 * @purpose علامت «بررسی شد» — فقط ادمین سیستم، روی monitoring_events
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/dashboard/load-role-page, features/admin/lib/access
 */

import { NextRequest, NextResponse } from 'next/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { createServiceClient } from '@/shared/lib/supabase/service'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { supabase, account, isAdmin } = await loadRolePageData()

  // فقط ادمین واقعی، حتی در حالت view-as هم مرکز پایش در دسترس نیست
  const admin = isAdmin && (await isSystemAdmin(supabase, account.id))
  if (!admin) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: string
    note?: string
    acknowledged?: boolean
  }
  if (!body.id) {
    return NextResponse.json({ error: 'id required' }, { status: 400 })
  }

  const acknowledged = body.acknowledged !== false
  const service = createServiceClient()
  const { error } = await service
    .from('monitoring_events')
    .update({
      acknowledged,
      acknowledged_by: acknowledged ? account.id : null,
      acknowledged_at: acknowledged ? new Date().toISOString() : null,
      note: typeof body.note === 'string' ? body.note.slice(0, 500) : undefined,
    })
    .eq('id', body.id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
