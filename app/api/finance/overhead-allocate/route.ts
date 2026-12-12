import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { runOverheadAllocation } from '@/features/finance/lib/overhead-allocation-run'
import { sendAlert } from '@/shared/lib/monitoring/alert'
import { withMonitoring } from '@/shared/lib/monitoring/with-monitoring'

async function handler(request: NextRequest) {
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

  // Monitoring: unabsorbed months (info)
  if (result.unabsorbed && result.unabsorbed.length > 0) {
    for (const u of result.unabsorbed) {
      sendAlert({
        severity: 'info',
        source: 'overhead-allocation',
        title: `ماه بدون پیشرفت (unabsorbed) — ${u.month}`,
        details: `مبلغ ${u.amount} تومان در ماه ${u.month} جذب نشد (ضرر دورهٔ توقف).`,
        projectId,
        dedupeKey: `overhead:unabsorbed:${projectId}:${u.month}:${u.kind}`,
      })
    }
  }

  // Monitoring: verify allocation sums per month
  try {
    const { data: allocs } = await supabase
      .from('overhead_allocations')
      .select('period_month, allocated_amount, month_amount')
      .eq('project_id', projectId)
      .in('period_month', result.months)
    if (allocs) {
      const byMonth = new Map<string, { alloc: number; total: number }>()
      for (const a of allocs as any[]) {
        const m = a.period_month
        if (!byMonth.has(m)) byMonth.set(m, { alloc: 0, total: a.month_amount ?? 0 })
        byMonth.get(m)!.alloc += a.allocated_amount ?? 0
      }
      for (const [m, v] of byMonth) {
        if (Math.abs(v.alloc - v.total) > 1) {
          sendAlert({
            severity: 'critical',
            source: 'overhead-allocation',
            title: `تخصیص بالاسری ناهمخوان — ${m}`,
            details: `جمع تخصیص‌یافته ${v.alloc} ≠ کل بالاسری ${v.total}`,
            projectId,
            dedupeKey: `overhead:alloc-mismatch:${projectId}:${m}`,
          })
        }
      }
    }
  } catch {
    /* ignore monitoring errors */
  }

  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
}

export const POST = withMonitoring(handler, { source: 'overhead-allocation' })
