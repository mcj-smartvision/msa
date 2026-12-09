/**
 * @file app/api/admin/notifications/broadcast/route.ts
 * @purpose پیام همگانی ادمین با انتخاب مخاطب
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین اعلان‌ها
 * @depends-on features/notifications/lib/access, features/notifications/lib/outbox, features/notifications/lib/recipients
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'
import { BROADCAST_SEND_BUDGET_MS } from '@/features/notifications/lib/config'
import { enqueueMany, processOutbox } from '@/features/notifications/lib/outbox'
import {
  getActiveProfileIds,
  getConnectedRecipients,
  getProjectMemberIds,
  getRoleRecipientIds,
} from '@/features/notifications/lib/recipients'

export const runtime = 'nodejs'
export const maxDuration = 60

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

    // Queue every message first, so nothing is lost if a send is slow.
    const batchId = `broadcast:${Date.now()}`
    const targets = await getConnectedRecipients(service, recipientIds, 'broadcast')

    const { enqueued } = await enqueueMany(
      service,
      targets.map((target) => ({
        recipientId: target.userId,
        chatId: target.chatId,
        eventType: 'broadcast',
        text,
        dedupeKey: `${batchId}:${target.userId}`,
      }))
    )

    // Then send what fits in the time budget. The rest stays queued for cron.
    const run = await processOutbox(service, enqueued, {
      dedupePrefix: batchId,
      budgetMs: BROADCAST_SEND_BUDGET_MS,
    })

    return NextResponse.json({
      ok: true,
      total: recipientIds.length,
      notConnected: recipientIds.length - targets.length,
      sent: run.sent,
      failed: run.failed,
      queued: run.remaining,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'broadcast failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
