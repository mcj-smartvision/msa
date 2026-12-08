/**
 * @file app/(dashboard)/layout.tsx
 * @purpose کامپوننت UI — مسیرها و layout (layout)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/dashboard/load-role-page, shared/lib/dashboard/role-nav, shared/components/layout/dashboard-layout-shell
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { getRoleNavLinks } from '@/shared/lib/dashboard/role-nav'
import { DashboardLayoutShell } from '@/shared/components/layout/dashboard-layout-shell'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const admin = await isSystemAdmin(supabase, user.id)
  const { context, projectOptions, activeProjectId, viewAs, account } = await loadRolePageData(
    supabase,
    user.id,
    user.email ?? '',
    admin
  )
  const roleNavLinks = getRoleNavLinks(context)

  // Identity stays the signed-in admin; only the dashboard role changes.
  return (
    <DashboardLayoutShell
      email={account.email}
      displayName={viewAs ? viewAs.adminName : undefined}
      isAdmin={admin}
      viewAs={
        viewAs
          ? {
              roleKey: viewAs.roleKey,
              roleLabel: viewAs.roleLabel,
              projectId: viewAs.projectId,
              projectName: viewAs.projectName,
              adminName: viewAs.adminName,
            }
          : null
      }
      roleNavLinks={roleNavLinks}
      projectOptions={projectOptions}
      projectId={activeProjectId}
    >
      {children}
    </DashboardLayoutShell>
  )
}
