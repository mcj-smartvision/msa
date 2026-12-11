/**
 * @file shared/lib/dashboard/role-page-guard.ts
 * @purpose منطق دامنه — گارد مشترک صفحه‌های داشبورد سمت‌ها در حالت پیش‌نمایش (role-page-guard)
 * @safe-to-edit CAREFUL
 * @affects داشبورد نقش‌ها و کنترل سنتر
 * @depends-on features/schedule/lib/access, shared/lib/dashboard/view-as, shared/types/dashboard
 */

import { redirect } from 'next/navigation'
import { hasRoleDashboardAccess, ROLE_DASHBOARD_ACCESS } from '@/features/schedule/lib/access'
import type { ViewAsRole } from '@/shared/lib/dashboard/view-as'
import type { DashboardUserContext } from '@/shared/types/dashboard'

/** Leaves the position preview and comes back to `path` — the page the admin asked for. */
export function leavePositionPreview(path: string): never {
  redirect(`/api/admin/view-as?next=${encodeURIComponent(path)}`)
}

/**
 * Guard for every role dashboard.
 *
 * Without a preview, a role that cannot open the page goes to /dashboard.
 * While a system admin previews another position, that position has no access, so the preview is
 * left first and the same page opens again — the admin is never bounced to /dashboard silently.
 */
export function requireRolePageAccess(
  context: DashboardUserContext,
  viewAs: ViewAsRole | null,
  /** Path of the current page, reopened after the preview is left. */
  path: string,
  access: {
    /** Role dashboard the page belongs to. */
    dashboard: keyof typeof ROLE_DASHBOARD_ACCESS
    /** Extra positions that may open this page (beyond the dashboard roles). */
    extra?: boolean
  }
): void {
  if (access.extra || hasRoleDashboardAccess(context, access.dashboard)) return
  if (viewAs) leavePositionPreview(path)
  redirect('/dashboard')
}
