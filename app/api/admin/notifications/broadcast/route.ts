/**
 * @file app/api/admin/notifications/broadcast/route.ts
 * @purpose پیام همگانی ادمین با انتخاب مخاطب
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین اعلان‌ها
 * @depends-on features/notifications/lib/access, features/notifications/lib/notify, features/notifications/lib/recipients
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'
import { deliverToUser } from '@/features/notifications/lib/notify'
import {
  getActiveProfileIds,
  getProjectMemberIds,
  getRoleRecipientIds,
} from '@/features/notifications/lib/recipients'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const body = (await request.json().catch(() => ({}))) as {
      text?: string
      audience?: 'all' | 'role' | 'project'
      role?: string
      projectId?: string
    }

    const text = (body.text ?? '').trim()
    if (!text) return NextResponse.json({ error: 'متن پیام خالی است' }, { status: 400 })
    if (text.length > 3500) return NextResponse.json({ error: 'متن پیام بیش از حد بلند است' }, { status: 400 })

    const service = createServiceClient()
    const audience = body.audience ?? 'all'

    let recipientIds: string[] = []
    if (audience === 'role') {
      if (!body.role || !body.projectId) {
        return NextResponse.json({ error: 'سمت و پروژه لازم است' }, { status: 400 })
      }
      recipientIds = await getRoleRecipientIds(service, body.role, body.projectId)
    } else if (audience === 'project') {
      if (!body.projectId) return NextResponse.json({ error: 'پروژه لازم است' }, { status: 400 })
      recipientIds = await getProjectMemberIds(service, body.projectId)
    } else {
      recipientIds = await getActiveProfileIds(service)
    }

    const batchId = `broadcast:${Date.now()}`
    const counts = { sent: 0, notConnected: 0, failed: 0 }

    for (const userId of recipientIds) {
      const outcome = await deliverToUser(service, userId, {
        eventType: 'broadcast',
        text,
        dedupeKey: `${batchId}:${userId}`,
      })
      if (outcome === 'sent') counts.sent += 1
      else if (outcome === 'skipped') counts.notConnected += 1
      else counts.failed += 1
    }

    return NextResponse.json({ ok: true, total: recipientIds.length, ...counts })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'broadcast failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
