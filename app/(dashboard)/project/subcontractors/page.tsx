/**
 * @file app/(dashboard)/project/subcontractors/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/admin/components/shared, features/project-manager/components/pm-subcontractors-page-client
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { PageHeader } from '@/features/admin/components/shared'
import { PmSubcontractorsPageClient } from '@/features/project-manager/components/pm-subcontractors-page-client'
import { PROJECT_MANAGER_PAGE_COPY } from '@/features/project-manager/config'

export default async function ProjectSubcontractorsPage() {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) redirect('/login')

  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData(
    supabase,
    user.id,
    user.email
  )

  if (context.isFirstLogin) redirect('/first-login')

  requireRolePageAccess(context, viewAs, '/project/subcontractors', {
    dashboard: 'project-manager',
    extra: context.positionKeys.includes('finance_admin'),
  })

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title={PROJECT_MANAGER_PAGE_COPY.subcontractorsTitle}
        description={PROJECT_MANAGER_PAGE_COPY.subcontractorsHint}
      />
      <PmSubcontractorsPageClient
        initialContext={context}
        projectOptions={projectOptions}
        initialProjectId={activeProjectId}
      />
    </div>
  )
}
