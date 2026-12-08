/**
 * @file shared/lib/dashboard/load-role-page.ts
 * @purpose منطق دامنه — زیرساخت مشترک سامانه (load-role-page)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/lib/dashboard/user-context, shared/lib/dashboard/view-as, shared/lib/project/project-cookie, shared/lib/project/resolve-active-project, shared/types/dashboard
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { fetchDashboardUserContext } from '@/shared/lib/dashboard/user-context'
import { resolveViewAsMember, type ViewAsMember } from '@/shared/lib/dashboard/view-as'
import { PROJECT_COOKIE } from '@/shared/lib/project/project-cookie'
import { resolveActiveProjectId } from '@/shared/lib/project/resolve-active-project'
import type { DashboardUserContext } from '@/shared/types/dashboard'

export interface RolePageData {
  context: DashboardUserContext
  projectOptions: { id: string; name: string }[]
  activeProjectId: string | null
  /** Set only when a system admin is previewing another member's dashboard. */
  viewAs: ViewAsMember | null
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
  email: string
): Promise<RolePageData> {
  const cookieProjectId = cookies().get(PROJECT_COOKIE)?.value ?? null

  // System admin preview: render the member's own role context instead of the admin's.
  const viewAs = await resolveViewAsMember(supabase, userId)
  const effectiveUserId = viewAs?.userId ?? userId
  const effectiveEmail = viewAs?.email || email
  const preferredProjectId = viewAs ? viewAs.projectId : cookieProjectId

  const context = await fetchDashboardUserContext(
    supabase,
    effectiveUserId,
    effectiveEmail,
    preferredProjectId
  )

  const projectOptions = await buildProjectOptions(supabase, context)
  const activeProjectId = resolveActiveProjectId(projectOptions, preferredProjectId)

  return { context, projectOptions, activeProjectId, viewAs }
}
