import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { commitManualBatch } from '@/features/technical-office/lib/planned-progress-batch'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const projectId = String(body.projectId ?? '')
    const activityId = String(body.activityId ?? '')
    const start = String(body.start ?? '')
    const finish = String(body.finish ?? '')
    const finalPercent = body.finalPercent == null ? null : Number(body.finalPercent)
    const days = Array.isArray(body.days) ? body.days : undefined
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    if (!activityId) return NextResponse.json({ error: 'activityId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const result = await commitManualBatch(supabase, {
      projectId,
      userId: user.id,
      activity: { activityId, start, finish, finalPercent, days },
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ذخیرهٔ ورود دستی ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
