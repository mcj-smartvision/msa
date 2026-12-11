import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import {
  commitPlannedBatch,
  loadPlannedPreview,
} from '@/features/technical-office/lib/planned-progress-batch'

export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const preview = await loadPlannedPreview(supabase, projectId)
    return NextResponse.json(preview)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'بارگذاری پیش‌نمایش ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const projectId = String(body.projectId ?? '')
    const activityIds = Array.isArray(body.activityIds) ? body.activityIds.map(String) : []
    const replaceActivityIds = Array.isArray(body.replaceActivityIds)
      ? body.replaceActivityIds.map(String)
      : []
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const result = await commitPlannedBatch(supabase, {
      projectId,
      userId: user.id,
      activityIds,
      replaceActivityIds,
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ذخیرهٔ batch ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
