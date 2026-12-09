/**
 * @file app/api/admin/notifications/logs/route.ts
 * @purpose تاریخچهٔ اعلان‌ها و وضعیت ارسال
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین اعلان‌ها
 * @depends-on features/notifications/lib/access
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const status = request.nextUrl.searchParams.get('status') ?? ''
    const limit = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get('limit') ?? 100)))

    const service = createServiceClient()
    let query = service
      .from('notification_outbox')
      .select('id, recipient_id, channel, event_type, project_id, text, status, attempts, last_error, created_at, sent_at')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (status === 'pending' || status === 'sent' || status === 'failed') {
      query = query.eq('status', status)
    }

    const { data: rows, error } = await query
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })

    const ids = [...new Set((rows ?? []).map((r) => String((r as { recipient_id: string }).recipient_id)))]
    const { data: profiles } = ids.length
      ? await service.from('profiles').select('id, full_name, email').in('id', ids)
      : { data: [] as Array<Record<string, unknown>> }

    const nameById = new Map<string, string>()
    for (const p of profiles ?? []) {
      const row = p as { id: string; full_name: string | null; email: string | null }
      nameById.set(String(row.id), row.full_name?.trim() || row.email || 'عضو')
    }

    const items = (rows ?? []).map((raw) => {
      const r = raw as Record<string, unknown>
      return {
        ...r,
        recipientName: nameById.get(String(r.recipient_id)) ?? 'عضو',
      }
    })

    return NextResponse.json({ items })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'load failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
