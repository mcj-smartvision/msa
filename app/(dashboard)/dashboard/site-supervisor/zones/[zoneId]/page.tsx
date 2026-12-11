/**
 * @file app/(dashboard)/dashboard/site-supervisor/zones/[zoneId]/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, shared/lib/dashboard/role-page-guard, features/supervisor/components/zone-map-full-page
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { ZoneMapFullPage } from '@/features/supervisor/components/zone-map-full-page'

export default async function SiteSupervisorZoneMapPage({
  params,
}: {
  params: { zoneId: string }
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
    `/dashboard/site-supervisor/zones/${encodeURIComponent(params.zoneId)}`,
    { dashboard: 'site-supervisor' }
  )

  return <ZoneMapFullPage zoneId={params.zoneId} />
}
