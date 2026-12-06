import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { hasRoleDashboardAccess } from '@/features/schedule/lib/access'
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

  const { context, projectOptions, activeProjectId } = await loadRolePageData(
    supabase,
    user.id,
    user.email
  )
  if (context.isFirstLogin) redirect('/first-login')
  if (!hasRoleDashboardAccess(context, 'project-manager')) redirect('/dashboard')

  const resolvedProjectId = searchParams?.projectId ?? activeProjectId

  return (
    <DelayAnalysisPage projectId={resolvedProjectId ?? activeProjectId ?? null} />
  )
}
