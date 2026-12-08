/**
 * @file app/api/admin/member-dashboards/route.ts
 * @purpose ماژول — فهرست پرسنل و داشبوردشان برای ادمین
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و پیش‌نمایش داشبورد اعضا
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, features/admin/lib/role-dashboard-routes
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { getRoleDashboardRoute } from '@/features/admin/lib/role-dashboard-routes'

export const dynamic = 'force-dynamic'

interface MemberRow {
  id: string
  project_id: string
  user_id: string
  email: string | null
  full_name: string | null
  positions: Array<{ key?: string | null; title?: string | null }> | null
}

interface MemberDashboardOption {
  id: string
  name: string
  email: string
  roleTitle: string
  projectId: string
  projectName: string
  href: string
  hasDashboard: boolean
}

/** Every active member with the live dashboard route of their primary position. */
export async function GET() {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = await isSystemAdmin(supabase, user.id)
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const [membersResult, projectsResult] = await Promise.all([
    supabase
      .from('v_project_members_with_positions')
      .select('id, project_id, user_id, email, full_name, positions')
      .eq('is_active', true),
    supabase.from('projects').select('id, name'),
  ])

  if (membersResult.error) {
    return NextResponse.json({ error: membersResult.error.message }, { status: 500 })
  }

  const projectNames = new Map(
    (projectsResult.data ?? []).map((project) => [project.id as string, project.name as string])
  )

  const members: MemberDashboardOption[] = ((membersResult.data ?? []) as MemberRow[]).map((row) => {
    const positions = row.positions ?? []
    const primary =
      positions.find((position) => position.key && getRoleDashboardRoute(position.key)) ??
      positions[0] ??
      null
    const route = primary?.key ? getRoleDashboardRoute(primary.key) : null
    return {
      id: row.id,
      name: row.full_name?.trim() || row.email || '—',
      email: row.email ?? '',
      roleTitle: primary?.title ?? '',
      projectId: row.project_id,
      projectName: projectNames.get(row.project_id) ?? '',
      href: route
        ? `${route}?projectId=${encodeURIComponent(row.project_id)}`
        : `/admin/projects/${row.project_id}/members/${row.id}`,
      hasDashboard: Boolean(route),
    }
  })

  members.sort(
    (a, b) =>
      a.projectName.localeCompare(b.projectName, 'fa') || a.name.localeCompare(b.name, 'fa')
  )

  return NextResponse.json({ members })
}
