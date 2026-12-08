/**
 * @file shared/components/layout/dashboard-layout-shell.tsx
 * @purpose کامپوننت UI — زیرساخت مشترک سامانه (dashboard-layout-shell)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/components/layout/dashboard-header, features/admin/components/view-as-banner, shared/lib/dashboard/role-nav, shared/types/dashboard
 */

'use client'

import { usePathname } from 'next/navigation'
import { DashboardHeader } from '@/shared/components/layout/dashboard-header'
import { ViewAsBanner } from '@/features/admin/components/view-as-banner'
import type { RoleNavLink } from '@/shared/lib/dashboard/role-nav'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'

export function DashboardLayoutShell({
  email,
  isAdmin,
  viewAs = null,
  roleNavLinks = [],
  projectOptions = [],
  children,
}: {
  email: string
  isAdmin: boolean
  viewAs?: ViewAsHeaderInfo | null
  roleNavLinks?: RoleNavLink[]
  projectOptions?: { id: string; name: string }[]
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const isAdminRoute = pathname.startsWith('/admin')
  const ownsChrome = pathname.startsWith('/dashboard/manager')
  const wideScheduleLayout = pathname.includes('/dashboard/technical-office')
  const siteSupervisorMobile = pathname.startsWith('/dashboard/site-supervisor')
  const banner = viewAs ? <ViewAsBanner viewAs={viewAs} /> : null

  if (isAdminRoute || ownsChrome) {
    return (
      <>
        {children}
        {viewAs ? <div className="h-12" aria-hidden /> : null}
        {banner}
      </>
    )
  }

  return (
    <div className={viewAs ? 'min-h-screen bg-[#5a7088] pb-12' : 'min-h-screen bg-[#5a7088]'}>
      <DashboardHeader
        email={email}
        isAdmin={isAdmin}
        viewAs={viewAs}
        roleNavLinks={roleNavLinks}
        projectOptions={projectOptions}
      />
      <main
        className={
          wideScheduleLayout
            ? 'w-full max-w-none px-2 sm:px-3 py-6'
            : siteSupervisorMobile
              ? 'container mx-auto px-2 py-3 sm:px-4 sm:py-6'
              : 'container mx-auto px-4 py-8'
        }
      >
        {children}
      </main>
      {banner}
    </div>
  )
}
