/**
 * @file app/(dashboard)/dashboard/site-supervisor/incidents/[id]/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, shared/lib/dashboard/role-page-guard, features/hse/components/incident-detail-page
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { IncidentDetailPage } from '@/features/hse/components/incident-detail-page'

/** جزئیات حادثه برای سرپرست کارگاه — بدون layout HSE */
export default async function SiteSupervisorIncidentDetailPage({
  params,
}: {
  params: { id: string }
}) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) redirect('/login')

  const { context, viewAs } = await loadRolePageData(supabase, user.id, user.email)

  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(
    context,
    viewAs,
    `/dashboard/site-supervisor/incidents/${encodeURIComponent(params.id)}`,
    { dashboard: 'site-supervisor' }
  )

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <IncidentDetailPage id={params.id} />
    </div>
  )
}
