/**
 * @file app/(dashboard)/admin/layout.tsx
 * @purpose کامپوننت UI — مسیرها و layout (layout)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/dashboard/view-as, features/admin/components/admin-nav
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { resolveViewAsRole } from '@/shared/lib/dashboard/view-as'
import { AdminShell } from '@/features/admin/components/admin-nav'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const admin = await isSystemAdmin(supabase, user.id)
  if (!admin) redirect('/dashboard')

  const viewAs = await resolveViewAsRole(supabase, user.id, user.email ?? '', admin)
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle()
  const adminName =
    viewAs?.adminName || profile?.full_name?.trim() || user.email?.split('@')[0] || ''

  return (
    <AdminShell
      email={user.email ?? undefined}
      name={adminName}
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
