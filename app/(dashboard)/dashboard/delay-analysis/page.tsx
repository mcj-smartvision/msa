import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { DelayAnalysisPage } from '@/features/delay-analysis/components/delay-analysis-page'

export const dynamic = 'force-dynamic'

export default async function DelayAnalysisRoute({
  searchParams,
}: {
  searchParams?: { projectId?: string }
}) {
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
  requireRolePageAccess(context, viewAs, '/dashboard/delay-analysis', {
    dashboard: 'project-manager',
  })

  const resolvedProjectId = searchParams?.projectId ?? activeProjectId

  return (
    <DelayAnalysisPage projectId={resolvedProjectId ?? activeProjectId ?? null} />
  )
}
