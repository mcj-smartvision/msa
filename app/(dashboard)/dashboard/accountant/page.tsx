/**
 * @file app/(dashboard)/dashboard/accountant/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/finance/components/accountant-dashboard
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { AccountantDashboard } from '@/features/finance/components/accountant-dashboard'

/** Project Accountant home — progress invoices overview */
export default async function AccountantDashboardPage() {
  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(context, viewAs, '/dashboard/accountant', { dashboard: 'accountant' })

  return (
    <AccountantDashboard
      key={activeProjectId ?? 'no-project'}
      initialContext={context}
      projectOptions={projectOptions}
      initialProjectId={activeProjectId}
    />
  )
}
