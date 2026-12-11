import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { runOverheadAllocation } from '@/features/finance/lib/overhead-allocation-run'

/**
 * POST /api/finance/overhead-allocate?projectId=...&month=1405-09
 * Body (optional): { rebuildPlanned?: boolean, rebuildActual?: boolean, note?: string }
 * Computes the stored overhead allocation history and inserts fresh rows.
 * Past months with an existing batch are skipped unless forced by `month`.
 */
export async function POST(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    const monthParam = request.nextUrl.searchParams.get('month') ?? ''
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)

    let body: { rebuildPlanned?: boolean; rebuildActual?: boolean; note?: string } = {}
    try {
      const raw = await request.text()
      if (raw.trim()) body = JSON.parse(raw) as typeof body
    } catch {
      body = {}
    }

    const forceMonths = monthParam ? [monthParam] : undefined
    const result = await runOverheadAllocation(supabase, projectId, {
      userId: user.id,
      forceMonths,
      rebuildPlanned: body.rebuildPlanned === true,
      rebuildActual: body.rebuildActual === true,
      notePrefix: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null,
    })
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'محاسبهٔ تخصیص بالاسری ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
