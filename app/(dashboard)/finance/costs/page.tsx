/**
 * @file app/(dashboard)/finance/costs/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/finance/components/costs-dashboard
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { CostsDashboard } from '@/features/finance/components/costs-dashboard'

export default async function FinanceCostsPage() {
  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')

  requireRolePageAccess(context, viewAs, '/finance/costs', {
    dashboard: 'accountant',
    extra: context.positionKeys.includes('project_manager'),
  })

  const canEdit =
    context.isSystemAdmin || context.positionKeys.includes('project_accountant')

  return (
    <CostsDashboard
      key={activeProjectId ?? 'no-project'}
      initialContext={context}
      projectOptions={projectOptions}
      initialProjectId={activeProjectId}
      canEdit={canEdit}
    />
  )
}
