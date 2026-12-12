/**
 * @file app/(dashboard)/layout.tsx
 * @purpose کامپوننت UI — مسیرها و layout (layout)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/dashboard/load-role-page, shared/lib/dashboard/role-nav, shared/components/layout/dashboard-layout-shell
 */

import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { getRoleNavLinks } from '@/shared/lib/dashboard/role-nav'
import { DashboardLayoutShell } from '@/shared/components/layout/dashboard-layout-shell'
import { MonitoringHeaderIcon, type HeaderEvent } from '@/features/monitoring/components/monitoring-header-icon'
import { createServiceClient } from '@/shared/lib/supabase/service'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Loaded once per request; the page below reuses this same result.
  const { context, projectOptions, activeProjectId, viewAs, account, isAdmin } =
    await loadRolePageData()
  const roleNavLinks = getRoleNavLinks(context)

  // آیکن پایش فقط برای ادمین واقعی (نه در view-as)
  let monitoringHeader: React.ReactNode = undefined
  if (isAdmin && !viewAs) {
    try {
      const service = createServiceClient()
      const [{ data: openRows }, { data: latestHealth }] = await Promise.all([
        service.from('monitoring_events').select('*').eq('status', 'open').order('first_seen_at', { ascending: false }).limit(50),
        service.from('health_checks').select('checked_at').order('checked_at', { ascending: false }).limit(1),
      ])
      const initialEvents = ((openRows ?? []) as { id: string; severity: HeaderEvent['severity']; title: string; source: string; occurrence_count: number; first_seen_at: string; acknowledged: boolean }[]).map((r) => ({
        id: r.id,
        severity: r.severity,
        title: r.title,
        source: r.source,
        occurrence_count: r.occurrence_count ?? 1,
        first_seen_at: r.first_seen_at,
        acknowledged: Boolean(r.acknowledged),
      }))
      monitoringHeader = (
        <MonitoringHeaderIcon
          initialEvents={initialEvents}
          initialLatestHealthAt={(latestHealth?.[0] as { checked_at?: string } | undefined)?.checked_at ?? null}
        />
      )
    } catch {
      monitoringHeader = undefined
    }
  }

  // Identity stays the signed-in admin; only the dashboard role changes.
  return (
    <DashboardLayoutShell
      email={account.email}
      displayName={viewAs ? viewAs.adminName : undefined}
      isAdmin={isAdmin}
      viewAs={
        viewAs
          ? {
              roleKey: viewAs.roleKey,
              roleLabel: viewAs.roleLabel,
              projectId: viewAs.projectId,
              projectName: viewAs.projectName,
              adminName: viewAs.adminName,
            }
          : null
      }
      roleNavLinks={roleNavLinks}
      monitoringHeader={monitoringHeader}
      projectOptions={projectOptions}
      projectId={activeProjectId}
    >
      {children}
    </DashboardLayoutShell>
  )
}
