/**
 * @file shared/components/layout/header-user-controls.tsx
 * @purpose کامپوننت UI — زیرساخت مشترک سامانه (header-user-controls)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/components/project/header-project-switcher, features/account/components/header-user-menu, features/admin/components/member-dashboard-switcher, shared/components/i18n/header-language-switcher, shared/components/layout/PersianCalendar, features/weather/components/header-weather, shared/types/dashboard
 */

'use client'

import { HeaderProjectSwitcher } from '@/shared/components/project/header-project-switcher'
import { HeaderUserMenu } from '@/features/account/components/header-user-menu'
import { MemberDashboardSwitcher } from '@/features/admin/components/member-dashboard-switcher'
import { HeaderLanguageSwitcher } from '@/shared/components/i18n/header-language-switcher'
import { PersianCalendar } from '@/shared/components/layout/PersianCalendar'
import { HeaderWeather } from '@/features/weather/components/header-weather'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'

/** Header left cluster (RTL — user at screen left, project chip immediately after user). */
export function HeaderUserControls({
  email,
  allowAllProject = false,
  showLanguage = true,
  projectOptions = [],
  showMemberDashboards = false,
  viewAs = null,
  lockProjects = false,
}: {
  email?: string
  allowAllProject?: boolean
  showLanguage?: boolean
  projectOptions?: { id: string; name: string }[]
  /** System admins: show the member-dashboard dropdown next to the user chip. */
  showMemberDashboards?: boolean
  /** Active member preview (member dashboard shown instead of the admin's own). */
  viewAs?: ViewAsHeaderInfo | null
  /** Member preview: keep the project chip on the member's own project list. */
  lockProjects?: boolean
}) {
  return (
    <div className="flex shrink-0 items-center gap-2 sm:gap-2">
      {showMemberDashboards ? <MemberDashboardSwitcher active={viewAs} /> : null}
      <HeaderUserMenu email={email} displayName={viewAs?.name} />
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
