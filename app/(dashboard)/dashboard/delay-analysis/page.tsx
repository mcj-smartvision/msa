import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { DelayAnalysisPage } from '@/features/delay-analysis/components/delay-analysis-page'

export const dynamic = 'force-dynamic'

export default async function DelayAnalysisRoute({
  searchParams,
}: {
  searchParams?: { projectId?: string }
}) {
  const { context, projectOptions, activeProjectId, viewAs } = await loadRolePageData()
  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(context, viewAs, '/dashboard/delay-analysis', {
    dashboard: 'project-manager',
  })

  const resolvedProjectId = searchParams?.projectId ?? activeProjectId

  return (
    <DelayAnalysisPage projectId={resolvedProjectId ?? activeProjectId ?? null} />
  )
}
