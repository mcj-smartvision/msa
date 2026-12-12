/**
 * @file app/(dashboard)/dashboard/storekeeper/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/dashboard/load-role-page, features/storekeeper/components/storekeeper-dashboard
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { StorekeeperDashboard } from '@/features/storekeeper/components/storekeeper-dashboard'

export default async function StorekeeperDashboardPage() {
  const { context, projectOptions, activeProjectId } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')

  const allowed =
    context.isSystemAdmin ||
    context.primaryRole === 'storekeeper' ||
    context.positionKeys.includes('storekeeper')

  if (!allowed) redirect('/dashboard')

  return (
    <StorekeeperDashboard
      key={activeProjectId ?? 'no-project'}
      initialContext={context}
      projectOptions={projectOptions}
      initialProjectId={activeProjectId}
    />
  )
}
