/**
 * @file app/(dashboard)/dashboard/site-supervisor/inspection-drawings/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, shared/lib/dashboard/role-page-guard, features/qc/components/qc-office-drawings-page
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { QcOfficeDrawingsPage } from '@/features/qc/components/qc-office-drawings-page'

export default async function SiteSupervisorInspectionDrawingsPage({
  searchParams,
}: {
  searchParams?: { projectId?: string; returnTo?: string; requestId?: string }
}) {
  const { context, activeProjectId, viewAs } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(context, viewAs, '/dashboard/site-supervisor/inspection-drawings', {
    dashboard: 'site-supervisor',
  })

  const resolvedProjectId = searchParams?.projectId ?? activeProjectId

  return (
    <QcOfficeDrawingsPage
      projectId={resolvedProjectId}
      returnTo={searchParams?.returnTo}
      requestId={searchParams?.requestId}
    />
  )
}
