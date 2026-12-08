/**
 * @file app/api/admin/view-as/route.ts
 * @purpose ماژول — تنظیم/حذف حالت مشاهده داشبورد یک عضو توسط ادمین
 * @safe-to-edit CAREFUL
 * @affects داشبورد نقش‌ها و کنترل سنتر
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/dashboard/view-as
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { VIEW_AS_MEMBER_COOKIE } from '@/shared/lib/dashboard/view-as'

export const dynamic = 'force-dynamic'

/** Body: { memberId: string } to preview a member, { memberId: null } to leave preview. */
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

  const body = (await request.json().catch(() => null)) as { memberId?: string | null } | null
  const memberId = typeof body?.memberId === 'string' ? body.memberId.trim() : ''

  if (!memberId) {
    const response = NextResponse.json({ ok: true, memberId: null })
    response.cookies.set(VIEW_AS_MEMBER_COOKIE, '', { path: '/', maxAge: 0 })
    return response
  }

  const { data: member } = await supabase
    .from('v_project_members_with_positions')
    .select('id, user_id')
    .eq('id', memberId)
    .eq('is_active', true)
    .maybeSingle()

  if (!member?.user_id) {
    return NextResponse.json({ error: 'Member not found' }, { status: 404 })
  }

  const response = NextResponse.json({ ok: true, memberId })
  response.cookies.set(VIEW_AS_MEMBER_COOKIE, memberId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  })
  return response
}
