/**
 * @file app/(dashboard)/dashboard/monitoring/page.tsx
 * @purpose مرکز پایش سیستم — فقط ادمین
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/dashboard/load-role-page, features/admin/lib/access, shared/lib/monitoring/store
 */

import { redirect } from 'next/navigation'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { getMonitoringCenterData } from '@/shared/lib/monitoring/store'
import { MonitoringCenter } from '@/features/monitoring/components/monitoring-center'
import { MonitoringRealtimeRefresh } from '@/features/monitoring/components/monitoring-realtime-refresh'

export const dynamic = 'force-dynamic'

export default async function MonitoringPage() {
  const { supabase, account, isAdmin } = await loadRolePageData()

  // فقط ادمین واقعی؛ در حالت view-as هم دسترسی نیست
  if (!isAdmin || !(await isSystemAdmin(supabase, account.id))) {
    redirect('/dashboard')
  }

  const data = await getMonitoringCenterData()

  return (
    <>
      <MonitoringRealtimeRefresh />
      <MonitoringCenter
        initialEvents={data.events}
        initialHealth={data.healthChecks}
        initialLatestHealth={data.latestHealth}
        sources={data.sources}
        projects={data.projects}
      />
    </>
  )
}
