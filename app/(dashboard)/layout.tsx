/**
 * @file app/(dashboard)/layout.tsx
 * @purpose کامپوننت UI — مسیرها و layout (layout)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/dashboard/user-context, shared/lib/dashboard/view-as, shared/lib/dashboard/load-role-page, shared/lib/dashboard/role-nav, shared/lib/project/project-cookie, shared/components/layout/dashboard-layout-shell
 */

import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { fetchDashboardUserContext } from '@/shared/lib/dashboard/user-context'
import { resolveViewAsMember } from '@/shared/lib/dashboard/view-as'
import { buildProjectOptions } from '@/shared/lib/dashboard/load-role-page'
import { getRoleNavLinks } from '@/shared/lib/dashboard/role-nav'
import { PROJECT_COOKIE } from '@/shared/lib/project/project-cookie'
import { DashboardLayoutShell } from '@/shared/components/layout/dashboard-layout-shell'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const cookieProjectId = cookies().get(PROJECT_COOKIE)?.value ?? null
  const admin = await isSystemAdmin(supabase, user.id)
  const viewAs = await resolveViewAsMember(supabase, user.id, admin)

  // Admin preview: header nav and projects come from the member, exactly like their own login.
  const context = await fetchDashboardUserContext(
    supabase,
    viewAs?.userId ?? user.id,
    viewAs?.email || user.email || '',
    viewAs ? viewAs.projectId : cookieProjectId
  )
  const roleNavLinks = getRoleNavLinks(context)
  const projectOptions = await buildProjectOptions(supabase, context)

  return (
    <DashboardLayoutShell
      email={viewAs?.email || user.email || ''}
      isAdmin={admin}
      viewAs={
        viewAs
          ? { memberId: viewAs.memberId, name: viewAs.fullName, email: viewAs.email }
          : null
      }
      roleNavLinks={roleNavLinks}
      projectOptions={projectOptions}
    >
      {children}
    </DashboardLayoutShell>
  )
}
