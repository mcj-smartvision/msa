/**
 * @file shared/lib/dashboard/view-as.ts
 * @purpose منطق دامنه — پیش‌نمایش داشبورد هر عضو توسط ادمین (view-as)
 * @safe-to-edit CAREFUL
 * @affects داشبورد نقش‌ها و کنترل سنتر
 * @depends-on features/admin/lib/access, shared/types/admin
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { isSystemAdmin } from '@/features/admin/lib/access'

/** Cookie holding the member id an admin is currently previewing. */
export const VIEW_AS_MEMBER_COOKIE = 'msa_view_as_member'

export interface ViewAsMember {
  memberId: string
  userId: string
  email: string
  fullName: string
  projectId: string
  positionKeys: string[]
}

interface MemberRow {
  id: string
  project_id: string
  user_id: string
  email: string | null
  full_name: string | null
  positions: Array<{ key?: string | null }> | null
}

export function readViewAsMemberId(): string | null {
  const value = cookies().get(VIEW_AS_MEMBER_COOKIE)?.value?.trim()
  return value ? value : null
}

/**
 * System admins only: member record whose dashboard is being previewed.
 * Returns null for everyone else (and when the cookie is stale/inactive).
 */
export async function resolveViewAsMember(
  supabase: SupabaseClient,
  adminUserId: string,
  knownAdmin?: boolean
): Promise<ViewAsMember | null> {
  const memberId = readViewAsMemberId()
  if (!memberId) return null

  const admin = knownAdmin ?? (await isSystemAdmin(supabase, adminUserId))
  if (!admin) return null

  const { data } = await supabase
    .from('v_project_members_with_positions')
    .select('id, project_id, user_id, email, full_name, positions')
    .eq('id', memberId)
    .eq('is_active', true)
    .maybeSingle()

  const row = data as MemberRow | null
  if (!row?.user_id) return null

  const positionKeys = (row.positions ?? [])
    .map((position) => position.key)
    .filter((key): key is string => Boolean(key))

  return {
    memberId: row.id,
    userId: row.user_id,
    email: row.email ?? '',
    fullName: row.full_name?.trim() || row.email || '',
    projectId: row.project_id,
    positionKeys,
  }
}
