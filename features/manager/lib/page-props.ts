/**
 * @file features/manager/lib/page-props.ts
 * @purpose منطق دامنه — داشبورد مدیر پروژه و KPI (page-props)
 * @safe-to-edit CAREFUL
 * @affects داشبورد مدیر پروژه و KPI
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, shared/lib/dashboard/roles, features/manager/lib/manager-nav
 */

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { hasRoleDashboardAccess } from '@/features/schedule/lib/access'
import { leavePositionPreview } from '@/shared/lib/dashboard/role-page-guard'
import { getSiteRoleLabel } from '@/shared/lib/dashboard/roles'
import { buildManagerNav, type ManagerNavModel } from '@/features/manager/lib/manager-nav'
import { getManagerNavCopy } from '@/features/manager/lib/i18n/nav-copy'
import { LOCALE_COOKIE } from '@/shared/lib/i18n/locale-cookie'
import { normalizeLocale } from '@/features/project-init/lib/i18n/utils'

export interface ManagerPageProps {
  user: { id: string; name: string; email: string; roleLabel: string; isAdmin: boolean }
  nav: ManagerNavModel
  projectOptions: { id: string; name: string }[]
  initialProjectId: string | null
}

/** Shared guard + props for every page under /dashboard/manager. */
export async function loadManagerPageProps(
  /** Path of the manager page, so leaving an admin position preview returns here. */
  path = '/dashboard/manager'
): Promise<ManagerPageProps> {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) redirect('/login')

  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData(
    supabase,
    user.id,
    user.email
  )

  // The manager dashboard belongs to the admin, not to a previewed position: leave the preview
  // first, otherwise the previewed role has no manager access and the page bounces to /dashboard.
  if (viewAs) leavePositionPreview(path)

  if (context.isFirstLogin) redirect('/first-login')
  if (!hasRoleDashboardAccess(context, 'manager')) redirect('/dashboard')

  const cookieStore = await cookies()
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value)
  const navCopy = getManagerNavCopy(locale)

  const roleLabel =
    !context.positionKeys.includes('project_manager') && context.isSystemAdmin
      ? navCopy.systemAdminRole
      : getSiteRoleLabel('project_manager', locale)

  return {
    user: {
      id: context.userId,
      name: context.fullName || context.email,
      email: user.email,
      roleLabel,
      isAdmin: context.isSystemAdmin,
    },
    nav: buildManagerNav(context, locale),
    projectOptions,
    initialProjectId: activeProjectId,
  }
}
