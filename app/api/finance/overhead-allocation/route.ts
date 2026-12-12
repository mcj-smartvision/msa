import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { loadOverheadAllocation } from '@/features/finance/lib/overhead-by-activity'

export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const data = await loadOverheadAllocation(supabase, projectId)
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'بارگذاری سهم بالاسری ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
