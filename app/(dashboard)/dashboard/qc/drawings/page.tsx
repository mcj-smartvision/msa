/**
 * @file app/(dashboard)/dashboard/qc/drawings/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/qc/components/qc-office-drawings-page
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { QcOfficeDrawingsPage } from '@/features/qc/components/qc-office-drawings-page'

export default async function QcOfficeDrawingsRoute({
  searchParams,
}: {
  searchParams?: { returnTo?: string; requestId?: string }
}) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) redirect('/login')

  const { context, activeProjectId, viewAs } = await loadRolePageData(supabase, user.id, user.email)

  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(context, viewAs, '/dashboard/qc/drawings', { dashboard: 'qc' })

  return (
    <QcOfficeDrawingsPage
      projectId={activeProjectId}
      returnTo={searchParams?.returnTo}
      requestId={searchParams?.requestId}
    />
  )
}
