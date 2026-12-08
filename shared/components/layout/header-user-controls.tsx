/**
 * @file shared/components/layout/header-user-controls.tsx
 * @purpose کامپوننت UI — زیرساخت مشترک سامانه (header-user-controls)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/components/project/header-project-switcher, features/account/components/header-user-menu, features/admin/components/position-dashboard-switcher, shared/components/i18n/header-language-switcher, shared/components/layout/PersianCalendar, features/weather/components/header-weather, shared/types/dashboard
 */

'use client'

import { HeaderProjectSwitcher } from '@/shared/components/project/header-project-switcher'
import { HeaderUserMenu } from '@/features/account/components/header-user-menu'
import { PositionDashboardSwitcher } from '@/features/admin/components/position-dashboard-switcher'
import { HeaderLanguageSwitcher } from '@/shared/components/i18n/header-language-switcher'
import { PersianCalendar } from '@/shared/components/layout/PersianCalendar'
import { HeaderWeather } from '@/features/weather/components/header-weather'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'

/** Header left cluster (RTL — user at screen left, project chip immediately after user). */
export function HeaderUserControls({
  email,
  displayName,
  allowAllProject = false,
  showLanguage = true,
  projectOptions = [],
  activeProjectId = null,
  showMemberDashboards = false,
  viewAs = null,
  lockProjects = false,
}: {
  email?: string
  /** Signed-in name to show instead of the login name (admin preview keeps the admin's name). */
  displayName?: string
  allowAllProject?: boolean
  showLanguage?: boolean
  projectOptions?: { id: string; name: string }[]
  /** Active project — the dashboard dropdown lists only this project's positions. */
  activeProjectId?: string | null
  /** System admins: show the position-dashboard dropdown next to the user chip. */
  showMemberDashboards?: boolean
  /** Active position preview (its dashboard is shown instead of the admin's own). */
  viewAs?: ViewAsHeaderInfo | null
  /** Keep the project chip on the previewed project. */
  lockProjects?: boolean
}) {
  return (
    <div className="flex shrink-0 items-center gap-2 sm:gap-2">
      {showMemberDashboards ? (
        <PositionDashboardSwitcher active={viewAs} projectId={activeProjectId} />
      ) : null}
      <HeaderUserMenu email={email} displayName={displayName} />
      <HeaderProjectSwitcher
        allowAll={allowAllProject}
        initialProjects={projectOptions}
        locked={lockProjects}
        className="min-w-0 max-w-[160px] sm:max-w-[200px]"
      />
      {showLanguage ? <HeaderLanguageSwitcher /> : null}
      <PersianCalendar />
      <HeaderWeather />
    </div>
  )
}
