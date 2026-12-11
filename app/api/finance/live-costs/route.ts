/**
 * @file app/api/finance/live-costs/route.ts
 * @purpose ماژول — مسیرها و layout (route)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/supabase/service, features/site-ops/lib/auth, features/admin/lib/access, features/workshop/lib/domain, features/workshop/lib/service, features/finance/lib/live-workshop-cost, features/finance/lib/workshop-cost-curve, features/finance/lib/load-live-cost-inputs, features/finance/lib/live-cost-traces
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { WorkshopError } from '@/features/workshop/lib/domain'
import { workshopErrorResponse } from '@/features/workshop/lib/service'
import { buildLiveWorkshopCostModel } from '@/features/finance/lib/live-workshop-cost'
import { buildCostCurve, buildItemCosts } from '@/features/finance/lib/workshop-cost-curve'
import { loadLiveCostInputs } from '@/features/finance/lib/load-live-cost-inputs'
import { buildLiveCostTraces } from '@/features/finance/lib/live-cost-traces'
import type { EvmBudgetBasis } from '@/features/evm/lib/metrics'
import { attachTraceHistory } from '@/features/calc-trace/lib/history'
import { compareWbs } from '@/features/schedule/lib/wbs-utils'
import { todayTehranIso } from '@/shared/lib/time/tehran'

export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) throw new WorkshopError('VALIDATION', 'projectId لازم است')

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const todayIso = todayTehranIso()

    const { evm, leafActivities, activities, purchases, overheadMonths, months, estimateBac } = await loadLiveCostInputs(
      supabase,
      projectId,
      todayIso
    )
    const datedPurchases = purchases.map((p) => ({
      date: p.purchaseDate,
      amount: p.amount,
      allocations: p.allocations,
    }))
    const model = buildLiveWorkshopCostModel({
      overheadMonths: months,
      activities: leafActivities,
      purchases: datedPurchases,
      todayIso,
    })
    const items = buildItemCosts({ overheadMonths: months, activities, purchases, todayIso })
    // PV and EV read only the manual BAC; without it the chart shows «ثبت نشده».
    const budgetBasis: EvmBudgetBasis = estimateBac ? 'manual_bac' : 'none'
    const curve = buildCostCurve({ overheadMonths: months, activities, purchases: datedPurchases, todayIso, bac: estimateBac })

    // AC excludes materials on site: employer purchases count only the consumed part.
    const roundMoney = (v: number) => Math.round(v * 100) / 100
    const consumedPurchases = roundMoney(model.employerPurchases - items.materialsOnSite)
    model.employerPurchases = consumedPurchases
    model.total = roundMoney(model.overhead + model.contractor + consumedPurchases)
    const purchaseRow = model.breakdown.find((r) => r.kind === 'employer-purchase')
    if (purchaseRow) {
      purchaseRow.amount = consumedPurchases
      purchaseRow.note = `${items.rows.reduce((s, r) => s + (r.purchaseAllocated > 0 ? 1 : 0), 0)} خرید — فقط مصرف‌شده`
    }

    let traces
    if (await isSystemAdmin(supabase, user.id)) {
      traces = buildLiveCostTraces({ model, curve, budgetBasis, activities: leafActivities })
      await attachTraceHistory(createServiceClient(), projectId, traces, todayIso)
    }

    return NextResponse.json(
      {
        ...model,
        activityCount: leafActivities.length,
        monthLabels: overheadMonths.map((month) => month.label),
        monthAmounts: overheadMonths.map((month) => month.amountToman),
        budgetBasis,
        curve,
        items: { ...items, rows: items.rows.sort((a, b) => compareWbs(a.wbs, b.wbs)) },
        ...(traces ? { traces } : {}),
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  } catch (error) {
    return workshopErrorResponse(error)
  }
}
