/**
 * @file app/api/admin/telegram/status/route.ts
 * @purpose لیست اعضا، وضعیت اتصال تلگرام و چک‌لیست سلامت راه‌اندازی
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 * @depends-on shared/lib/supabase/server, shared/lib/supabase/service, features/notifications/lib/access
 */

import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'
import {
  getTelegramWebhookInfo,
  telegramBotUsername,
  telegramConfigured,
  telegramToken,
  telegramWebhookSecret,
} from '@/features/notifications/lib/telegram'
import { appBaseUrl } from '@/features/notifications/lib/templates'
import { getPositionLabel } from '@/shared/lib/i18n/position-labels'

export interface AdminMemberRow {
  id: string
  name: string
  email: string | null
  contactEmail: string | null
  connected: boolean
  enabled: boolean
  connectedAt: string | null
  roles: string[]
  projects: string[]
}

interface PositionInView {
  key?: string | null
  title?: string | null
  name_fa?: string | null
  name_en?: string | null
  name_de?: string | null
}

export interface TelegramHealth {
  env: {
    telegramBotToken: boolean
    telegramBotUsername: boolean
    telegramWebhookSecret: boolean
    appUrl: boolean
    cronSecret: boolean
  }
  expectedWebhookUrl: string
  tables: Array<{ name: string; exists: boolean }>
  tableCheckError: string | null
  webhook: {
    url: string
    matchesExpected: boolean
    pendingUpdateCount: number
    lastErrorMessage: string | null
    lastErrorDate: number | null
    error: string | null
  }
}

/** Tables and views that migration 119 and the panel need. */
const REQUIRED_TABLES = [
  'user_notification_connections',
  'telegram_connect_codes',
  'notification_rules',
  'notification_outbox',
  'app_settings',
]

async function tableExists(service: SupabaseClient, table: string): Promise<boolean> {
  const { error } = await service.from(table).select('*', { count: 'exact', head: true })
  if (error) {
    // 42P01 = relation does not exist. Any other error still means the table answers.
    return error.code !== '42P01' && !/does not exist/i.test(error.message)
  }
  return true
}

/**
 * Prefer information_schema via the helper RPC. Fall back to probing selects
 * when the helper is missing (e.g. migration not run) so the check still works.
 */
async function existingTableNames(service: SupabaseClient): Promise<{ names: Set<string>; helperError: string | null }> {
  const { data, error } = await service.rpc('check_tables_exist', { table_names: REQUIRED_TABLES })
  if (!error && Array.isArray(data)) {
    return { names: new Set(data.map((row: { table_name: string }) => row.table_name)), helperError: null }
  }
  // Fallback: probe each table. Record the helper error so the UI can explain it.
  const probed = await Promise.all(
    REQUIRED_TABLES.map(async (name) => ({ name, exists: await tableExists(service, name) }))
  )
  return {
    names: new Set(probed.filter((row) => row.exists).map((row) => row.name)),
    helperError: error?.message ?? 'helper function missing',
  }
}

async function loadHealth(service: SupabaseClient): Promise<TelegramHealth> {
  const expectedWebhookUrl = `${appBaseUrl()}/api/telegram/webhook`

  const [tableCheck, webhookResult] = await Promise.all([
    existingTableNames(service),
    telegramToken() ? getTelegramWebhookInfo() : Promise.resolve(null),
  ])

  const live = webhookResult?.ok ? webhookResult.result : null
  const url = live?.url ?? ''

  let webhookError: string | null = webhookResult && !webhookResult.ok ? webhookResult.error : null
  if (webhookError && /abort|timeout/i.test(webhookError)) {
    webhookError = 'Telegram webhook info timed out after 6 seconds. Check network or bot token.'
  }

  const tables = REQUIRED_TABLES.map((name) => ({ name, exists: tableCheck.names.has(name) }))

  return {
    env: {
      telegramBotToken: Boolean(telegramToken()),
      telegramBotUsername: Boolean(telegramBotUsername()),
      telegramWebhookSecret: Boolean(telegramWebhookSecret()),
      appUrl: Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim()),
      cronSecret: Boolean(process.env.CRON_SECRET?.trim()),
    },
    expectedWebhookUrl,
    tables,
    tableCheckError: tableCheck.helperError,
    webhook: {
      url,
      matchesExpected: Boolean(url) && url.replace(/\/+$/, '') === expectedWebhookUrl.replace(/\/+$/, ''),
      pendingUpdateCount: live?.pending_update_count ?? 0,
      lastErrorMessage: live?.last_error_message ?? null,
      lastErrorDate: live?.last_error_date ?? null,
      error: webhookError,
    },
  }
}

export async function GET(request: Request) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    // Optional project scope: the header project switcher sends its id here.
    const projectId = new URL(request.url).searchParams.get('projectId')?.trim() || null

    const service = createServiceClient()
    const [profilesRes, connectionsRes, memberRowsRes, projectsRes, health] = await Promise.all([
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
        .select('user_id, project_id, positions')
        .eq('is_active', true)
        .limit(5000),
      service.from('projects').select('id, name'),
      loadHealth(service),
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

    const projectNameById = new Map(
      (projectsRes.data ?? []).map((row) => [String((row as { id: string }).id), String((row as { name: string }).name)])
    )

    // One entry per project the user belongs to, with Persian role labels.
    type Membership = { projectId: string; projectName: string; roles: string[] }
    const membershipsByUser = new Map<string, Membership[]>()
    for (const row of memberRows ?? []) {
      const r = row as {
        user_id: string
        project_id: string
        positions?: Array<PositionInView | string> | null
      }
      const roles: string[] = []
      for (const position of r.positions ?? []) {
        if (typeof position === 'string') {
          roles.push(position)
          continue
        }
        const key = position.key ?? ''
        roles.push(
          getPositionLabel(
            { key, title: position.title ?? key, name_fa: position.name_fa, name_en: position.name_en, name_de: position.name_de },
            'fa'
          )
        )
      }
      const list = membershipsByUser.get(String(r.user_id)) ?? []
      const projectName = projectNameById.get(String(r.project_id)) ?? ''
      const existing = list.find((entry) => entry.projectId === String(r.project_id))
      if (existing) {
        for (const role of roles) if (!existing.roles.includes(role)) existing.roles.push(role)
      } else {
        list.push({ projectId: String(r.project_id), projectName, roles })
      }
      membershipsByUser.set(String(r.user_id), list)
    }

    const members: AdminMemberRow[] = (profiles ?? [])
      // With a project selected, keep only people who work in that project.
      .filter((raw) => {
        if (!projectId) return true
        const list = membershipsByUser.get(String((raw as { id: string }).id)) ?? []
        return list.some((entry) => entry.projectId === projectId)
      })
      .map((raw) => {
        const p = raw as { id: string; full_name: string | null; email: string | null; contact_email: string | null }
        const connection = connectionByUser.get(String(p.id))
        const allMemberships = membershipsByUser.get(String(p.id)) ?? []
        const memberships = projectId
          ? allMemberships.filter((entry) => entry.projectId === projectId)
          : allMemberships
        return {
          id: String(p.id),
          name: p.full_name?.trim() || p.email?.split('@')[0] || 'عضو',
          email: p.email,
          contactEmail: p.contact_email,
          connected: Boolean(connection?.chatId),
          enabled: connection?.enabled ?? false,
          connectedAt: connection?.connectedAt ?? null,
          roles: [...new Set(memberships.flatMap((entry) => entry.roles))],
          projects: [...new Set(memberships.map((entry) => entry.projectName).filter(Boolean))],
        }
      })

    return NextResponse.json({
      members,
      warnings,
      health,
      summary: {
        total: members.length,
        connected: members.filter((m) => m.connected).length,
        disconnected: members.filter((m) => !m.connected).length,
      },
      projectId,
      telegram: {
        configured: telegramConfigured(),
        botUsername: telegramBotUsername(),
        webhookSecretSet: Boolean(telegramWebhookSecret()),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'load failed'
    console.error('[admin/telegram/status]', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
