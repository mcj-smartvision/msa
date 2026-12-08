/**
 * @file shared/lib/dashboard/view-as.ts
 * @purpose منطق دامنه — پیش‌نمایش داشبورد هر سمت توسط ادمین (view-as)
 * @safe-to-edit CAREFUL
 * @affects داشبورد نقش‌ها و کنترل سنتر
 * @depends-on features/admin/lib/access, features/admin/lib/role-dashboard-routes, shared/lib/dashboard/roles
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { getRoleDashboardRoute } from '@/features/admin/lib/role-dashboard-routes'
import { getSiteRoleLabel } from '@/shared/lib/dashboard/roles'

/** Cookie holding the position key an admin is currently previewing. */
export const VIEW_AS_ROLE_COOKIE = 'msa_view_as_role'
/** Cookie holding the project the previewed position belongs to. */
export const VIEW_AS_PROJECT_COOKIE = 'msa_view_as_project'

export interface ViewAsRole {
  /** Position key selected in the admin dropdown. */
  roleKey: string
  roleLabel: string
  dashboardPath: string
  projectId: string
  projectName: string
  /** Active member of that position — source of the dashboard data. */
  memberId: string
  memberUserId: string
  memberName: string
  /** Signed-in admin (identity never changes while previewing). */
  adminName: string
  adminEmail: string
}

interface MemberRow {
  id: string
  project_id: string
  user_id: string
  email: string | null
  full_name: string | null
  positions: Array<{ key?: string | null }> | null
}

export function readViewAsCookies(): { roleKey: string; projectId: string } | null {
  const store = cookies()
  const roleKey = store.get(VIEW_AS_ROLE_COOKIE)?.value?.trim()
  const projectId = store.get(VIEW_AS_PROJECT_COOKIE)?.value?.trim()
  if (!roleKey || !projectId) return null
  return { roleKey, projectId }
}

/**
 * System admins only: position dashboard being previewed for a project.
 * Returns null for everyone else (and when the cookie is stale/empty).
 */
export async function resolveViewAsRole(
  supabase: SupabaseClient,
  adminUserId: string,
  adminEmail: string,
  knownAdmin?: boolean
): Promise<ViewAsRole | null> {
  const selected = readViewAsCookies()
  if (!selected) return null

  const dashboardPath = getRoleDashboardRoute(selected.roleKey)
  if (!dashboardPath) return null

  const admin = knownAdmin ?? (await isSystemAdmin(supabase, adminUserId))
  if (!admin) return null

  const [projectResult, profileResult, membersResult, positionResult] = await Promise.all([
    supabase.from('projects').select('id, name').eq('id', selected.projectId).maybeSingle(),
    supabase.from('profiles').select('full_name').eq('id', adminUserId).maybeSingle(),
    supabase
      .from('v_project_members_with_positions')
      .select('id, project_id, user_id, email, full_name, positions')
      .eq('project_id', selected.projectId)
      .eq('is_active', true),
    supabase
      .from('positions')
      .select('title, name_fa')
      .eq('project_id', selected.projectId)
      .eq('key', selected.roleKey)
      .eq('is_active', true)
      .maybeSingle(),
  ])

  const project = projectResult.data as { id: string; name: string } | null
  if (!project) return null

  const members = (membersResult.data ?? []) as MemberRow[]
  const member =
    members.find((row) =>
      (row.positions ?? []).some((position) => position.key === selected.roleKey)
    ) ?? null

  // A position without an active member has no authentic dashboard data to show.
  if (!member?.user_id) return null

  return {
    roleKey: selected.roleKey,
    roleLabel:
      (positionResult.data as { title?: string | null; name_fa?: string | null } | null)?.name_fa?.trim() ||
      (positionResult.data as { title?: string | null } | null)?.title?.trim() ||
      getSiteRoleLabel(selected.roleKey as Parameters<typeof getSiteRoleLabel>[0], 'fa'),
    dashboardPath,
    projectId: project.id,
    projectName: project.name,
    memberId: member.id,
    memberUserId: member.user_id,
    memberName: member.full_name?.trim() || member.email || '',
    adminName: profileResult.data?.full_name?.trim() || adminEmail.split('@')[0] || '',
    adminEmail,
  }
}
