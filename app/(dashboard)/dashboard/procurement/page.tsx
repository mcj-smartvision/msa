/**
 * @file app/(dashboard)/dashboard/procurement/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/procurement/components/procurement-dashboard
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { ProcurementDashboard } from '@/features/procurement/components/procurement-dashboard'

export default async function ProcurementDashboardPage() {
  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(context, viewAs, '/dashboard/procurement', { dashboard: 'procurement' })

  return (
    <ProcurementDashboard
      key={activeProjectId ?? 'no-project'}
      initialContext={context}
      projectOptions={projectOptions}
      initialProjectId={activeProjectId}
    />
  )
}
