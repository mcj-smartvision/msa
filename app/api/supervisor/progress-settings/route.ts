import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { isSystemAdmin } from '@/features/admin/lib/access'
import {
  getProjectProgressSettings,
  setProjectProgressSettings,
} from '@/features/supervisor/lib/progress-settings'

export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const settings = await getProjectProgressSettings(supabase, projectId)
    return NextResponse.json({ ...settings, isSystemAdmin: await isSystemAdmin(supabase, user.id) })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'خطا'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const projectId = String(body.projectId ?? '')
    const historyReadOnly = Boolean(body.historyReadOnly)
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    if (!(await isSystemAdmin(supabase, user.id))) {
      return NextResponse.json({ error: 'فقط ادمین سیستم می‌تواند این تنظیم را تغییر دهد' }, { status: 403 })
    }
    await setProjectProgressSettings(supabase, { projectId, userId: user.id, historyReadOnly })
    return NextResponse.json({ ok: true, historyReadOnly })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'خطا'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
