/**
 * @file features/finance/lib/overhead-by-activity.ts
 * @purpose منطق دامنه — حسابداری، هزینه، overhead و صورت‌وضعیت (overhead-by-activity)
 * @safe-to-edit CAREFUL
 * @affects صفحهٔ حسابداری — سهم بالاسری به ازای فعالیت
 * @depends-on features/finance/lib/load-live-cost-inputs, features/finance/lib/overhead-schedule-months, features/schedule/lib/monthly-deducted-weight, features/schedule/lib/leaf-activities, shared/lib/project-model/overhead, shared/lib/project-model/progress
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { loadLiveCostInputs } from '@/features/finance/lib/load-live-cost-inputs'
import { parseOverheadMonthLabel } from '@/features/finance/lib/overhead-schedule-months'
import { taskBaselineDates } from '@/features/schedule/lib/leaf-activities'
import { toIsoDateOnly } from '@/features/schedule/lib/dates'
import type { DeductedWeightMonth } from '@/features/schedule/lib/monthly-deducted-weight'
import { plannedWeightsOnMonths } from '@/features/schedule/lib/planned-month-weight'
import {
  accrueOverheadMonths,
  allocateOverheadByActivity,
  type OverheadMonth,
} from '@/shared/lib/project-model/overhead'
import { latestPercentAt } from '@/shared/lib/project-model/progress'
import { todayTehranIso } from '@/shared/lib/time/tehran'
import { estimateFromRow } from '@/features/manager/lib/cost-estimate'

type Row = Record<string, unknown>

export type OverheadByActivityRow = {
  id: string
  wbs: string | null
  name: string
  planned: number
  actual: number
  difference: number
}

export type OverheadByActivityResult = {
  months: Array<{ label: string; startIso: string; amount: number }>
  rows: OverheadByActivityRow[]
  totals: {
    planned: number
    actual: number
    difference: number
    plannedUnallocated: number
    actualUnallocated: number
  }
  plannedMonthlyTotal: number
}

export async function loadOverheadAllocation(
  supabase: SupabaseClient,
  projectId: string
): Promise<OverheadByActivityResult> {
  const today = todayTehranIso()
  const inputs = await loadLiveCostInputs(supabase, projectId, today)

  const recordedMap = new Map<string, number>()
  for (const month of inputs.overheadMonths) {
    if (month.amountToman > 0) recordedMap.set(month.startIso, month.amountToman)
  }

  const months: OverheadMonth[] = inputs.months.map((month) => ({
    startIso: month.startIso,
    endIso: month.endIso,
    label: month.label,
    amountToman: recordedMap.has(month.startIso) ? recordedMap.get(month.startIso)! : null,
  }))

  const accrual = accrueOverheadMonths(months, today)
  const monthCosts = accrual.rows.map((row) => row.amount)

  const deductedMonths: DeductedWeightMonth[] = inputs.months.map((month) => {
    const parsed = parseOverheadMonthLabel(month.label)
    return {
      key: month.startIso,
      label: month.label,
      jy: parsed?.jy ?? 0,
      jm: parsed?.jm ?? 0,
      startIso: month.startIso,
      endIso: month.endIso,
    }
  })

  const baselineById = new Map<string, { start: string | null; finish: string | null }>()
  for (const row of inputs.taskRows) {
    baselineById.set(String(row.id), taskBaselineDates(row))
  }
  for (const row of inputs.packageRows) {
    baselineById.set(String(row.id), {
      start: toIsoDateOnly((row.start_date as string) ?? null),
      finish: toIsoDateOnly((row.finish_date as string) ?? null),
    })
  }

  const activities = inputs.leafActivities.map((activity) => {
    const baseline = baselineById.get(activity.id) ?? { start: activity.start, finish: activity.finish }
    const plannedWeights = plannedWeightsOnMonths(
      activity.weight,
      baseline.start,
      baseline.finish,
      deductedMonths
    )
    const actualWeights = deductedMonths.map((month, index) => {
      const prevPercent =
        index === 0
          ? 0
          : latestPercentAt(activity.id, activity.progressHistory.map((p) => ({ activityId: activity.id, reportDate: p.date, percentComplete: p.percent })), deductedMonths[index - 1]!.endIso) ?? 0
      const currPercent =
        latestPercentAt(activity.id, activity.progressHistory.map((p) => ({ activityId: activity.id, reportDate: p.date, percentComplete: p.percent })), month.endIso) ?? 0
      const delta = Math.max(0, currPercent - prevPercent)
      return (activity.weight * delta) / 100
    })
    return {
      id: activity.id,
      wbs: activity.wbs,
      name: activity.name,
      weight: activity.weight,
      plannedWeights,
      actualWeights,
    }
  })

  const estimateRes = await supabase
    .from('project_cost_estimates')
    .select('*')
    .eq('project_id', projectId)
    .maybeSingle()
  let monthlyOverhead: number | null = null
  try {
    const estimateRow = estimateRes.data ? estimateFromRow(estimateRes.data as Row) : null
    monthlyOverhead = estimateRow?.monthlyOverhead ?? null
  } catch {
    monthlyOverhead = null
  }
  const plannedMonthlyTotal =
    monthlyOverhead != null && monthlyOverhead > 0
      ? monthlyOverhead
      : 900_000_000 / Math.max(1, inputs.months.length)

  const result = allocateOverheadByActivity(activities, monthCosts)

  const rows: OverheadByActivityRow[] = activities.map((activity) => {
    const allocation = result.rows.get(activity.id)!
    return {
      id: activity.id,
      wbs: activity.wbs,
      name: activity.name,
      planned: allocation.planned,
      actual: allocation.actual,
      difference: allocation.difference,
    }
  })

  return {
    months: accrual.rows.map((row, index) => ({
      label: row.label,
      startIso: row.startIso,
      amount: row.amount,
    })),
    rows: rows.sort((a, b) => (a.wbs ?? '').localeCompare(b.wbs ?? '', undefined, { numeric: true })),
    totals: {
      planned: result.plannedTotal,
      actual: result.actualTotal,
      difference: Math.round((result.actualTotal - result.plannedTotal) * 100) / 100,
      plannedUnallocated: result.plannedUnallocated,
      actualUnallocated: result.actualUnallocated,
    },
    plannedMonthlyTotal,
  }
}
