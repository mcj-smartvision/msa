/**
 * @file app/api/admin/telegram/status/route.ts
 * @purpose لیست اعضا و وضعیت اتصال تلگرام هر نفر
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 * @depends-on shared/lib/supabase/server, shared/lib/supabase/service, features/notifications/lib/access
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'
import { telegramBotUsername, telegramConfigured, telegramWebhookSecret } from '@/features/notifications/lib/telegram'

export interface AdminMemberRow {
  id: string
  name: string
  email: string | null
  contactEmail: string | null
  connected: boolean
  enabled: boolean
  connectedAt: string | null
  roles: string[]
}

export async function GET() {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const service = createServiceClient()
    const [profilesRes, connectionsRes, memberRowsRes] = await Promise.all([
      service
        .from('profiles')
        .select('id, full_name, email, contact_email, is_active')
        .eq('is_active', true)
        .order('full_name', { ascending: true })
        .limit(3000),
      service
        .from('user_notification_connections')
        .select('user_id, chat_id, notifications_enabled, connected_at')
        .eq('channel', 'telegram'),
      service
        .from('v_project_members_with_positions')
        .select('user_id, positions')
        .eq('is_active', true)
        .limit(5000),
    ])

    const { data: profiles } = profilesRes
    const { data: connections } = connectionsRes
    const { data: memberRows } = memberRowsRes

    // A missing table or view (e.g. migration 119 not run) would otherwise
    // look like "nobody is connected". Say it out loud instead.
    const warnings: string[] = []
    if (profilesRes.error) warnings.push(`profiles: ${profilesRes.error.message}`)
    if (connectionsRes.error) {
      warnings.push(`user_notification_connections: ${connectionsRes.error.message}`)
    }
    if (memberRowsRes.error) warnings.push(`v_project_members_with_positions: ${memberRowsRes.error.message}`)

    const connectionByUser = new Map<string, { chatId: string | null; enabled: boolean; connectedAt: string | null }>()
    for (const row of connections ?? []) {
      const r = row as { user_id: string; chat_id: string | null; notifications_enabled: boolean; connected_at: string | null }
      connectionByUser.set(String(r.user_id), {
        chatId: r.chat_id,
        enabled: r.notifications_enabled,
        connectedAt: r.connected_at,
      })
    }

    const rolesByUser = new Map<string, Set<string>>()
    for (const row of memberRows ?? []) {
      const r = row as { user_id: string; positions?: Array<{ title?: string } | string> | null }
      const set = rolesByUser.get(String(r.user_id)) ?? new Set<string>()
      for (const p of r.positions ?? []) {
        const title = typeof p === 'string' ? p : p.title
        if (title) set.add(title)
      }
      rolesByUser.set(String(r.user_id), set)
    }

    const members: AdminMemberRow[] = (profiles ?? []).map((raw) => {
      const p = raw as { id: string; full_name: string | null; email: string | null; contact_email: string | null }
      const connection = connectionByUser.get(String(p.id))
      return {
        id: String(p.id),
        name: p.full_name?.trim() || p.email?.split('@')[0] || 'عضو',
        email: p.email,
        contactEmail: p.contact_email,
        connected: Boolean(connection?.chatId),
        enabled: connection?.enabled ?? false,
        connectedAt: connection?.connectedAt ?? null,
        roles: [...(rolesByUser.get(String(p.id)) ?? [])],
      }
    })

    return NextResponse.json({
      members,
      warnings,
      summary: {
        total: members.length,
        connected: members.filter((m) => m.connected).length,
        disconnected: members.filter((m) => !m.connected).length,
      },
      telegram: {
        configured: telegramConfigured(),
        botUsername: telegramBotUsername(),
        webhookSecretSet: Boolean(telegramWebhookSecret()),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'load failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
