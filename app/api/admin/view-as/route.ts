/**
 * @file app/api/admin/view-as/route.ts
 * @purpose ماژول — تنظیم/حذف حالت مشاهده داشبورد یک سمت توسط ادمین
 * @safe-to-edit CAREFUL
 * @affects داشبورد نقش‌ها و کنترل سنتر
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, features/admin/lib/role-dashboard-routes, shared/lib/dashboard/view-as, shared/lib/project/project-cookie
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { getRoleDashboardRoute } from '@/features/admin/lib/role-dashboard-routes'
import {
  VIEW_AS_PROJECT_COOKIE,
  VIEW_AS_ROLE_COOKIE,
} from '@/shared/lib/dashboard/view-as'
import { PROJECT_COOKIE } from '@/shared/lib/project/project-cookie'

export const dynamic = 'force-dynamic'

const COOKIE_MAX_AGE = 60 * 60 * 8

interface MemberRow {
  positions: Array<{ key?: string | null }> | null
}

/**
 * Leaves the preview and returns to the page the admin asked for, so an admin who opens the manager
 * dashboard while previewing a position is not sent back to /dashboard.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const raw = url.searchParams.get('next') ?? ''
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/admin'
  const response = NextResponse.redirect(new URL(next, url.origin))
  response.cookies.set(VIEW_AS_ROLE_COOKIE, '', { path: '/', maxAge: 0 })
  response.cookies.set(VIEW_AS_PROJECT_COOKIE, '', { path: '/', maxAge: 0 })
  return response
}

/** Body: { roleKey, projectId } to preview a position dashboard, { roleKey: null } to leave. */
export async function POST(request: Request) {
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

  const body = (await request.json().catch(() => null)) as {
    roleKey?: string | null
    projectId?: string | null
  } | null
  const roleKey = typeof body?.roleKey === 'string' ? body.roleKey.trim() : ''

  if (!roleKey) {
    const response = NextResponse.json({ ok: true, href: '/admin' })
    response.cookies.set(VIEW_AS_ROLE_COOKIE, '', { path: '/', maxAge: 0 })
    response.cookies.set(VIEW_AS_PROJECT_COOKIE, '', { path: '/', maxAge: 0 })
    return response
  }

  const dashboardPath = getRoleDashboardRoute(roleKey)
  if (!dashboardPath) {
    return NextResponse.json({ error: 'Unknown position' }, { status: 400 })
  }

  const projectId = typeof body?.projectId === 'string' ? body.projectId.trim() : ''
  if (!projectId) {
    return NextResponse.json({ error: 'Project is required' }, { status: 400 })
  }

  const [projectResult, membersResult] = await Promise.all([
    supabase.from('projects').select('id').eq('id', projectId).eq('is_active', true).maybeSingle(),
    supabase
      .from('v_project_members_with_positions')
      .select('positions')
      .eq('project_id', projectId)
      .eq('is_active', true),
  ])

  if (!projectResult.data) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const hasHolder = ((membersResult.data ?? []) as MemberRow[]).some((row) =>
    (row.positions ?? []).some((position) => position.key === roleKey)
  )
  if (!hasHolder) {
    return NextResponse.json(
      { error: 'این سمت در این پروژه هنوز عضو فعالی ندارد.' },
      { status: 409 }
    )
  }

  const response = NextResponse.json({
    ok: true,
    href: `${dashboardPath}?projectId=${encodeURIComponent(projectId)}`,
  })
  const common = { path: '/', maxAge: COOKIE_MAX_AGE, sameSite: 'lax' as const }
  response.cookies.set(VIEW_AS_ROLE_COOKIE, roleKey, { ...common, httpOnly: true })
  response.cookies.set(VIEW_AS_PROJECT_COOKIE, projectId, { ...common, httpOnly: true })
  // Role dashboards resolve their project from this cookie.
  response.cookies.set(PROJECT_COOKIE, projectId, common)
  return response
}
