/**
 * @file features/notifications/lib/recipients.ts
 * @purpose یافتن گیرندگان بر اساس سمت و پروژه (با کنترل دسترسی)
 * @safe-to-edit CAREFUL
 * @affects اعلان‌های تلگرام
 * @depends-on features/admin/lib/defaults, shared/lib/dashboard/roles, features/notifications/lib/types
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { ADMIN_EMAIL } from '@/features/admin/lib/defaults'
import { resolvePrimaryRole, getSiteRoleLabel, type SiteRoleKey } from '@/shared/lib/dashboard/roles'
import type { NotificationConnection } from '@/features/notifications/lib/types'

export async function getConnection(
  client: SupabaseClient,
  userId: string
): Promise<NotificationConnection | null> {
  const { data, error } = await client
    .from('user_notification_connections')
    .select('id, user_id, channel, chat_id, username, notifications_enabled, preferences, connected_at')
    .eq('user_id', userId)
    .eq('channel', 'telegram')
    .maybeSingle()
  if (error || !data) return null
  return {
    ...(data as NotificationConnection),
    preferences: (data as { preferences?: Record<string, boolean> }).preferences ?? {},
  }
}

export interface ConnectedRecipient {
  userId: string
  chatId: string
}

/**
 * Filter `userIds` down to the users who have a working Telegram connection
 * and did not switch `eventType` off. One query per 200 ids.
 */
export async function getConnectedRecipients(
  client: SupabaseClient,
  userIds: string[],
  eventType?: string
): Promise<ConnectedRecipient[]> {
  const out: ConnectedRecipient[] = []
  for (let i = 0; i < userIds.length; i += 200) {
    const { data, error } = await client
      .from('user_notification_connections')
      .select('user_id, chat_id, notifications_enabled, preferences')
      .eq('channel', 'telegram')
      .in('user_id', userIds.slice(i, i + 200))

    // Do not turn a broken query into "nobody is connected".
    if (error) throw new Error(`user_notification_connections: ${error.message}`)

    for (const raw of data ?? []) {
      const row = raw as {
        user_id: string
        chat_id: string | null
        notifications_enabled: boolean
        preferences: Record<string, boolean> | null
      }
      if (!row.chat_id || !row.notifications_enabled) continue
      if (eventType && row.preferences?.[eventType] === false) continue
      out.push({ userId: row.user_id, chatId: row.chat_id })
    }
  }
  return out
}

/**
 * Users who hold `role` inside `projectId` and are active members of it.
 * Membership is the access check: no project access, no notification.
 */
export async function getRoleRecipientIds(
  client: SupabaseClient,
  role: string,
  projectId: string
): Promise<string[]> {
  if (!role || !projectId) return []

  const { data: positions } = await client
    .from('positions')
    .select('id')
    .eq('project_id', projectId)
    .eq('key', role)

  const positionIds = (positions ?? []).map((p) => String((p as { id: string }).id))
  if (positionIds.length === 0) return []

  const { data: links } = await client
    .from('member_positions')
    .select('project_member_id')
    .in('position_id', positionIds)

  const memberIds = [...new Set((links ?? []).map((l) => String((l as { project_member_id: string }).project_member_id)))]
  if (memberIds.length === 0) return []

  const { data: members } = await client
    .from('project_members')
    .select('user_id')
    .eq('project_id', projectId)
    .eq('is_active', true)
    .in('id', memberIds)

  return [...new Set((members ?? []).map((m) => String((m as { user_id: string }).user_id)))]
}

export async function getProjectMemberIds(
  client: SupabaseClient,
  projectId: string
): Promise<string[]> {
  const { data } = await client
    .from('project_members')
    .select('user_id')
    .eq('project_id', projectId)
    .eq('is_active', true)
  return [...new Set((data ?? []).map((m) => String((m as { user_id: string }).user_id)))]
}

/** Platform admins: system_admin / it_admin roles plus the bootstrap ADMIN_EMAIL. */
export async function getAdminUserIds(client: SupabaseClient): Promise<string[]> {
  const ids = new Set<string>()

  const { data: roleRows } = await client
    .from('user_system_roles')
    .select('user_id, system_role:system_roles(key, is_active)')
    .limit(500)

  for (const row of roleRows ?? []) {
    const raw = (row as { system_role: unknown }).system_role
    const role = (Array.isArray(raw) ? raw[0] : raw) as { key?: string; is_active?: boolean } | null
    if (role?.is_active && (role.key === 'system_admin' || role.key === 'it_admin')) {
      ids.add(String((row as { user_id: string }).user_id))
    }
  }

  const { data: adminProfile } = await client
    .from('profiles')
    .select('id')
    .ilike('email', ADMIN_EMAIL)
    .maybeSingle()
  if (adminProfile?.id) ids.add(String(adminProfile.id))

  return [...ids]
}

export async function getActiveProfileIds(client: SupabaseClient): Promise<string[]> {
  const { data } = await client
    .from('profiles')
    .select('id')
    .eq('is_active', true)
    .limit(5000)
  return (data ?? []).map((p) => String((p as { id: string }).id))
}

export interface ProfileSummary {
  id: string
  fullName: string
  roleLabel: string
  email: string | null
  contactEmail: string | null
}

export async function getProfileSummary(
  client: SupabaseClient,
  userId: string
): Promise<ProfileSummary | null> {
  const { data: profile } = await client
    .from('profiles')
    .select('id, full_name, email, contact_email')
    .eq('id', userId)
    .maybeSingle()
  if (!profile) return null

  const { data: members } = await client
    .from('project_members')
    .select('id')
    .eq('user_id', userId)
    .eq('is_active', true)
    .limit(50)

  let roleLabel = 'عضو'
  const memberIds = (members ?? []).map((m) => String((m as { id: string }).id))
  if (memberIds.length > 0) {
    const { data: links } = await client
      .from('member_positions')
      .select('position:positions(key)')
      .in('project_member_id', memberIds)
      .limit(100)
    const keys = (links ?? [])
      .map((l) => {
        const raw = (l as { position: unknown }).position
        const pos = (Array.isArray(raw) ? raw[0] : raw) as { key?: string } | null
        return pos?.key
      })
      .filter((key): key is string => Boolean(key))
    const primary = resolvePrimaryRole(keys)
    if (primary) roleLabel = getSiteRoleLabel(primary as SiteRoleKey)
  }

  const row = profile as { id: string; full_name: string | null; email: string | null; contact_email: string | null }
  return {
    id: row.id,
    fullName: row.full_name?.trim() || row.email?.split('@')[0] || 'عضو',
    roleLabel,
    email: row.email,
    contactEmail: row.contact_email,
  }
}
