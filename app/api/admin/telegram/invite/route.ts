/**
 * @file app/api/admin/telegram/invite/route.ts
 * @purpose ارسال دعوت شخصی (کد یکبارمصرف) به یک یا همهٔ اعضا
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 * @depends-on features/notifications/lib/invites, features/notifications/lib/access
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'
import { createConnectCode, sendInviteEmail } from '@/features/notifications/lib/invites'

export const runtime = 'nodejs'

type InviteResult = {
  userId: string
  name: string
  email: string | null
  status: 'sent' | 'no_email' | 'failed' | 'already_connected' | 'link_created'
  link?: string
  error?: string
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const body = (await request.json().catch(() => ({}))) as {
      userId?: string
      userIds?: string[]
      all?: boolean
      remind?: boolean
      createOnly?: boolean
    }

    const service = createServiceClient()

    // -- createOnly: return a fresh link for the copy / QR buttons --
    if (body.createOnly) {
      const userId = String(body.userId ?? '')
      if (!userId) return NextResponse.json({ error: 'userId لازم است' }, { status: 400 })
      const { link, expiresAt } = await createConnectCode(service, userId)
      return NextResponse.json({ ok: true, link, expiresAt })
    }

    const { data: profiles } = await service
      .from('profiles')
      .select('id, full_name, email, contact_email')
      .eq('is_active', true)
      .limit(3000)

    const profileRows = (profiles ?? []).map((raw) => {
      const p = raw as { id: string; full_name: string | null; email: string | null; contact_email: string | null }
      return {
        id: String(p.id),
        name: p.full_name?.trim() || p.email?.split('@')[0] || 'عضو',
        email: (p.contact_email && !p.contact_email.endsWith('@site.local') ? p.contact_email : p.email) ?? null,
      }
    })

    const targets = body.all
      ? profileRows
      : profileRows.filter((p) => (body.userIds ?? [body.userId ?? '']).map(String).includes(p.id))

    if (targets.length === 0) {
      return NextResponse.json({ error: 'گیرنده‌ای انتخاب نشده است' }, { status: 400 })
    }

    const { data: connections } = await service
      .from('user_notification_connections')
      .select('user_id, chat_id')
      .eq('channel', 'telegram')
    const connected = new Set(
      (connections ?? [])
        .filter((c) => Boolean((c as { chat_id: string | null }).chat_id))
        .map((c) => String((c as { user_id: string }).user_id))
    )

    const results: InviteResult[] = []
    for (const target of targets) {
      if (connected.has(target.id) && body.remind !== true) {
        results.push({ userId: target.id, name: target.name, email: target.email, status: 'already_connected' })
        continue
      }
      if (body.remind === true && connected.has(target.id)) {
        results.push({ userId: target.id, name: target.name, email: target.email, status: 'already_connected' })
        continue
      }
      if (!target.email || target.email.endsWith('@site.local')) {
        results.push({ userId: target.id, name: target.name, email: null, status: 'no_email' })
        continue
      }

      try {
        const { link } = await createConnectCode(service, target.id)
        const sent = await sendInviteEmail(target.email, target.name, link)
        results.push({
          userId: target.id,
          name: target.name,
          email: target.email,
          status: sent.ok ? 'sent' : 'failed',
          link,
          error: sent.error,
        })
      } catch (error) {
        results.push({
          userId: target.id,
          name: target.name,
          email: target.email,
          status: 'failed',
          error: error instanceof Error ? error.message : 'failed',
        })
      }
    }

    const counts = {
      sent: results.filter((r) => r.status === 'sent').length,
      noEmail: results.filter((r) => r.status === 'no_email').length,
      failed: results.filter((r) => r.status === 'failed').length,
      alreadyConnected: results.filter((r) => r.status === 'already_connected').length,
    }

    return NextResponse.json({ ok: true, results, counts })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'invite failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
