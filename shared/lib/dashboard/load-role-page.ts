/**
 * @file shared/lib/dashboard/load-role-page.ts
 * @purpose منطق دامنه — زیرساخت مشترک سامانه (load-role-page)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/lib/dashboard/user-context, shared/lib/dashboard/view-as, shared/lib/dashboard/roles, shared/lib/project/project-cookie, shared/lib/project/resolve-active-project, shared/types/dashboard
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { fetchDashboardUserContext } from '@/shared/lib/dashboard/user-context'
import { resolveViewAsRole, type ViewAsRole } from '@/shared/lib/dashboard/view-as'
import { resolvePrimaryRole } from '@/shared/lib/dashboard/roles'
import { PROJECT_COOKIE } from '@/shared/lib/project/project-cookie'
import { resolveActiveProjectId } from '@/shared/lib/project/resolve-active-project'
import type { DashboardUserContext } from '@/shared/types/dashboard'

export interface RolePageData {
  context: DashboardUserContext
  projectOptions: { id: string; name: string }[]
  activeProjectId: string | null
  /** Set only when a system admin is previewing a position dashboard. */
  viewAs: ViewAsRole | null
  /** Signed-in account (always the admin, even while previewing). */
  account: { id: string; email: string; name: string }
}

/** Project list for header switcher and role dashboards. */
export async function buildProjectOptions(
  supabase: SupabaseClient,
  context: DashboardUserContext
): Promise<{ id: string; name: string }[]> {
  let projectOptions = context.projects.map((p) => ({ id: p.project.id, name: p.project.name }))

  // System admin / finance_admin can switch any active project (header switcher lists all).
  const canSeeAllProjects =
    context.isSystemAdmin || context.positionKeys.includes('finance_admin')

  if (canSeeAllProjects) {
    const { data } = await supabase
      .from('projects')
      .select('id, name')
      .eq('is_active', true)
      .order('name')
    if (data?.length) {
      projectOptions = data as { id: string; name: string }[]
    }
  }

  return projectOptions
}

/** Shared loader for role dashboards (matches storekeeper page pattern). */
export async function loadRolePageData(
  supabase: SupabaseClient,
  userId: string,
  email: string,
  /** Already-resolved admin flag (e.g. from the dashboard layout). */
  knownAdmin?: boolean
): Promise<RolePageData> {
  const cookieProjectId = cookies().get(PROJECT_COOKIE)?.value ?? null

  // Admin preview: render the selected position's project data, but keep the admin signed in.
  const viewAs = await resolveViewAsRole(supabase, userId, email, knownAdmin)
  const dataUserId = viewAs?.memberUserId ?? userId
  const preferredProjectId = viewAs ? viewAs.projectId : cookieProjectId

  const base = await fetchDashboardUserContext(
    supabase,
    dataUserId,
    email,
    preferredProjectId,
    // The previewed member is never an admin in view-as mode.
    viewAs ? false : knownAdmin
  )

  const context: DashboardUserContext = viewAs
    ? {
        ...base,
        // Identity stays the admin's; only the dashboard role/project changes.
        userId,
        email,
        fullName: viewAs.adminName || base.fullName,
        isFirstLogin: false,
        isSystemAdmin: false,
        positionKeys: [viewAs.roleKey],
        primaryRole: resolvePrimaryRole([viewAs.roleKey]),
        activeProjectId: viewAs.projectId,
      }
    : base

  const projectOptions = await buildProjectOptions(supabase, context)
  const activeProjectId = resolveActiveProjectId(projectOptions, preferredProjectId)

  return {
    context,
    projectOptions,
    activeProjectId,
    viewAs,
    account: {
      id: userId,
      email,
      name: viewAs?.adminName || base.fullName || email,
    },
  }
}
