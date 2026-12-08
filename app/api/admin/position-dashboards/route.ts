/**
 * @file app/api/admin/position-dashboards/route.ts
 * @purpose ماژول — فهرست سمت‌های دارای داشبورد برای ادمین
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و پیش‌نمایش داشبورد سمت‌ها
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, features/admin/lib/role-dashboard-routes, shared/lib/i18n/position-labels
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import {
  ROLE_DASHBOARD_ORDER,
  ROLE_DASHBOARD_ROUTES,
} from '@/features/admin/lib/role-dashboard-routes'
import { getPositionLabel } from '@/shared/lib/i18n/position-labels'

export const dynamic = 'force-dynamic'

interface PositionRow {
  project_id: string
  key: string
  title: string
  name_fa?: string | null
  name_en?: string | null
  name_de?: string | null
}

interface MemberRow {
  project_id: string
  positions: Array<{ key?: string | null; title?: string | null }> | null
}

interface PositionDashboardOption {
  roleKey: string
  title: string
  projectId: string
  projectName: string
  memberCount: number
  hasMember: boolean
}

function roleRank(key: string): number {
  const index = (ROLE_DASHBOARD_ORDER as readonly string[]).indexOf(key)
  return index === -1 ? 999 : index
}

/** Every project position that has a live dashboard, with its head count. */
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

  const [projectsResult, positionsResult, membersResult, profileResult] = await Promise.all([
    supabase.from('projects').select('id, name').eq('is_active', true),
    supabase
      .from('positions')
      .select('project_id, key, title, name_fa, name_en, name_de')
      .eq('is_active', true),
    supabase.from('v_project_members_with_positions').select('project_id, positions').eq('is_active', true),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ])

  if (projectsResult.error) {
    return NextResponse.json({ error: projectsResult.error.message }, { status: 500 })
  }

  const projectNames = new Map(
    (projectsResult.data ?? []).map((project) => [project.id as string, project.name as string])
  )
  const members = (membersResult.data ?? []) as MemberRow[]

  // Head count per project|position key.
  const memberCounts = new Map<string, number>()
  for (const member of members) {
    for (const position of member.positions ?? []) {
      if (!position.key || !ROLE_DASHBOARD_ROUTES[position.key]) continue
      const key = `${member.project_id}|${position.key}`
      memberCounts.set(key, (memberCounts.get(key) ?? 0) + 1)
    }
  }

  const seen = new Set<string>()
  const options: PositionDashboardOption[] = []

  for (const row of (positionsResult.data ?? []) as PositionRow[]) {
    const projectName = projectNames.get(row.project_id)
    if (!projectName || !row.key || !ROLE_DASHBOARD_ROUTES[row.key]) continue
    const key = `${row.project_id}|${row.key}`
    if (seen.has(key)) continue
    seen.add(key)
    const memberCount = memberCounts.get(key) ?? 0
    options.push({
      roleKey: row.key,
      title: getPositionLabel(row, 'fa'),
      projectId: row.project_id,
      projectName,
      memberCount,
      hasMember: memberCount > 0,
    })
  }

  // Positions created only through membership rows (projects without seeded positions).
  for (const member of members) {
    const projectName = projectNames.get(member.project_id)
    if (!projectName) continue
    for (const position of member.positions ?? []) {
      if (!position.key || !ROLE_DASHBOARD_ROUTES[position.key]) continue
      const key = `${member.project_id}|${position.key}`
      if (seen.has(key)) continue
      seen.add(key)
      options.push({
        roleKey: position.key,
        title: getPositionLabel({ key: position.key, title: position.title ?? position.key }, 'fa'),
        projectId: member.project_id,
        projectName,
        memberCount: memberCounts.get(key) ?? 0,
        hasMember: (memberCounts.get(key) ?? 0) > 0,
      })
    }
  }

  options.sort(
    (a, b) =>
      a.projectName.localeCompare(b.projectName, 'fa') ||
      roleRank(a.roleKey) - roleRank(b.roleKey) ||
      a.title.localeCompare(b.title, 'fa')
  )

  return NextResponse.json({
    admin: {
      name: profileResult.data?.full_name?.trim() || user.email?.split('@')[0] || '',
      email: user.email ?? '',
    },
    positions: options,
  })
}
