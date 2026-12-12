/**
 * @file app/(dashboard)/finance/payables/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/finance/components/contractor-payables
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { ContractorPayables } from '@/features/finance/components/contractor-payables'

/** بدهی پیمانکاران — liabilities tracked separately from expense recognition */
export default async function FinancePayablesPage() {
  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')

  requireRolePageAccess(context, viewAs, '/finance/payables', {
    dashboard: 'accountant',
    extra: context.positionKeys.includes('project_manager'),
  })

  const canEdit =
    context.isSystemAdmin ||
    context.positionKeys.includes('project_accountant') ||
    context.positionKeys.includes('finance_admin')

  return (
    <ContractorPayables
      key={activeProjectId ?? 'no-project'}
      initialContext={context}
      projectOptions={projectOptions}
      initialProjectId={activeProjectId}
      canEdit={canEdit}
    />
  )
}
