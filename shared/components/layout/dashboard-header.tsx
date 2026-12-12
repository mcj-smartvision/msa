/**
 * @file shared/components/layout/dashboard-header.tsx
 * @purpose کامپوننت UI — زیرساخت مشترک سامانه (dashboard-header)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/components/i18n/locale-provider, shared/lib/dashboard/role-nav, shared/components/brand/brand-logo, shared/components/layout/header-user-controls, shared/lib/utils, shared/lib/i18n/chrome, shared/types/dashboard
 */

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale } from '@/shared/components/i18n/locale-provider'
import type { RoleNavLink } from '@/shared/lib/dashboard/role-nav'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'
import { BrandLogo } from '@/shared/components/brand/brand-logo'
import { HeaderUserControls } from '@/shared/components/layout/header-user-controls'
import { APP_NAME } from '@/shared/lib/brand'
import { getChromeMessages } from '@/shared/lib/i18n/chrome'
import { cn } from '@/shared/lib/utils'

interface DashboardHeaderProps {
  email: string
  displayName?: string
  isAdmin: boolean
  viewAs?: ViewAsHeaderInfo | null
  roleNavLinks?: RoleNavLink[]
  /** آیکن مرکز پایش (فقط ادمین) */
  monitoringHeader?: React.ReactNode
  projectOptions?: { id: string; name: string }[]
  projectId?: string | null
}

export function DashboardHeader({
  email,
  displayName,
  isAdmin,
  viewAs = null,
  roleNavLinks = [],
  monitoringHeader,
  projectOptions = [],
  projectId = null,
}: DashboardHeaderProps) {
  const { app, locale } = useLocale()
  const pathname = usePathname()
  const chrome = getChromeMessages(locale)

  const roleNav = roleNavLinks.map((link) => ({ href: link.href, label: link.label }))
  // Admin preview shows the member's own chrome (nav, projects) — no admin extras.
  const adminChrome = isAdmin && !viewAs
  const homeHref = adminChrome ? '/admin' : roleNav[0]?.href ?? '/dashboard'
  const settingsLink = { href: '/settings', label: app.settings }

  const navItems = adminChrome
    ? [{ href: '/admin', label: chrome.controlCenter }]
    : [
        ...(roleNav.length > 0 ? roleNav : [{ href: '/dashboard', label: chrome.dashboard }]),
        settingsLink,
      ]

  return (
    <header className="sticky top-0 z-50 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 shadow-sm">
      <div className="container mx-auto flex h-14 items-center justify-between gap-4 px-4">
        <nav className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2 overflow-x-auto">
          <Link href={homeHref} className="flex items-center gap-2 font-bold shrink-0 me-2" aria-label={APP_NAME}>
            <BrandLogo size="sm" withName />
          </Link>
          {navItems.map((item) => {
            const active =
              pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors',
                  active
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {adminChrome ? monitoringHeader : null}
          <HeaderUserControls
          email={email}
          displayName={displayName}
          allowAllProject={adminChrome}
          showLanguage
          projectOptions={projectOptions}
          activeProjectId={projectId}
          showMemberDashboards={isAdmin}
          viewAs={viewAs}
          lockProjects={Boolean(viewAs)}
          />
        </div>
      </div>
    </header>
  )
}
