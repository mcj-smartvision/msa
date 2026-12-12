/**
 * @file app/(dashboard)/admin/layout.tsx
 * @purpose کامپوننت UI — مسیرها و layout (layout)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/dashboard/view-as, features/admin/components/admin-nav
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { AdminShell } from '@/features/admin/components/admin-nav'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Same loader as the dashboard layout: user, admin flag and preview come once per request.
  const { account, viewAs, isAdmin } = await loadRolePageData()

  if (!isAdmin) redirect('/dashboard')

  return (
    <AdminShell
      email={account.email}
      name={account.name}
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
    >
      {children}
    </AdminShell>
  )
}
