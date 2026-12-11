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
import { latestPercentAt, plannedPercentWorkdays } from '@/shared/lib/project-model/progress'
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
  /** Month-by-month split behind the totals; the click panel reads this. */
  months: OverheadActivityMonthTrace[]
}

// ---------------------------------------------------------------------------
// Stored-batch versioning (the one-day-activity correction)
// ---------------------------------------------------------------------------

/**
 * The Actual rule changed (month from daily reports, packages included).
 */
export const ACTUAL_RULE_VERSION = 'actual-from-reports-v2'

/**
 * Exact-shape check of the stored-batch marker in a row's `note`.
 */
export function actualRuleMarker(note: string | null | undefined): string {
  const found = String(note ?? '').match(/actual-rule:v2(?:-[a-z0-9-]+)?/i)
  return found ? found[0] : ''
}

export function hasActualRuleMarker(note: string | null | undefined): boolean {
  return actualRuleMarker(note) !== ''
}

type StoredRowLike = {
  activity_id: string | null
  period_month: string
  kind: string
  basis: string
  weight: number
  delta_percent: number
  weighted_progress: number
  denominator: number
  share_ratio: number
  allocated_amount: number
  percent_start: number
  percent_end: number
  note?: string | null
}

/**
 * Choose the stored batch the page shows, one (activity, month, kind) at a time.
 *
 * - A row written by the corrected Actual rule (note carries the marker)
 *   wins over any older row.
 * - Without the marker, the newer `calculated_at` wins (existing behavior).
 *
 * Rows are taken in ascending `calculated_at` order; a missing marker never
 * overwrites a marked row.
 */
export function pickStoredTraceRows<T extends StoredRowLike>(rows: T[]): Map<string, T> {
  const byKey = new Map<string, T>()
  const marked = new Map<string, boolean>()
  for (const row of rows) {
    if (!row.activity_id) continue
    const key = `${row.activity_id}|${String(row.period_month).slice(0, 10)}|${row.kind}`
    const isMarked = row.kind === 'actual' && hasActualRuleMarker(row.note)
    if (isMarked) {
      byKey.set(key, row)
      marked.set(key, true)
    } else if (marked.get(key) !== true) {
      byKey.set(key, row)
    }
  }
  return byKey
}

export type OverheadActivityMonthTrace = {
  monthStartIso: string
  label: string
  amount: number
  planned: {
    percentStart: number
    percentEnd: number
    weight: number
    delta: number
    weighted: number
    denominator: number
    share: number
    allocated: number
    basis: string
  }
  actual: {
    percentStart: number
    percentEnd: number
    weight: number
    delta: number
    weighted: number
    denominator: number
    share: number
    allocated: number
    basis: string
  }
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
      const delta = currPercent - prevPercent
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

  // Month-by-month split behind each row total, from the same parts the total
  // was built from, so the click panel always matches the numbers on screen.
  // When a stored batch exists (overhead_allocations), its saved explanation
  // replaces the recomputed one — the DB row is the single source of truth.
  type StoredRow = {
    activity_id: string | null
    period_month: string
    kind: string
    basis: string
    weight: number
    delta_percent: number
    weighted_progress: number
    denominator: number
    share_ratio: number
    allocated_amount: number
    percent_start: number
    percent_end: number
    note?: string | null
  }
    const storedTrace = new Map<string, StoredRow>()
  try {
    const { data: storedData } = await supabase
      .from('overhead_allocations')
      .select(
        'activity_id, period_month, kind, basis, weight, delta_percent, weighted_progress, denominator, share_ratio, allocated_amount, percent_start, percent_end, note'
      )
      .eq('project_id', projectId)
      .order('calculated_at', { ascending: true })
    // Ascending order: normally the newest batch wins; a row from the
    // corrected Actual rule (marked note) always wins over an older rule.
    const picked = pickStoredTraceRows((storedData ?? []) as StoredRow[])
    for (const [key, row] of picked) storedTrace.set(key, row)
  } catch {
    /* no stored history yet — traces use the computed parts */
  }

  // Per-month denominators (floored parts), the same ones the split used.
  const plannedDenom = monthCosts.map((_, index) =>
    activities.reduce((sum, a) => sum + Math.max(0, a.plannedWeights[index] ?? 0), 0)
  )
  const actualDenom = monthCosts.map((_, index) =>
    activities.reduce((sum, a) => sum + Math.max(0, a.actualWeights[index] ?? 0), 0)
  )

  const rows: OverheadByActivityRow[] = activities.map((activity) => {
    const allocation = result.rows.get(activity.id)!
    const leaf = inputs.leafActivities.find((a) => a.id === activity.id)
    const baseline = baselineById.get(activity.id) ?? {
      start: leaf?.start ?? null,
      finish: leaf?.finish ?? null,
    }
    const entries = (leaf?.progressHistory ?? []).map((p) => ({
      activityId: activity.id,
      reportDate: p.date,
      percentComplete: p.percent,
    }))
    const plannedPercentOf = (date: string | null) =>
      date ? plannedPercentWorkdays({ start: baseline.start, finish: baseline.finish }, date, () => true) : 0

    const monthTraces: OverheadActivityMonthTrace[] = deductedMonths.map((month, index) => {
      const before = index === 0 ? null : deductedMonths[index - 1]!.endIso
      const actualStart = before ? (latestPercentAt(activity.id, entries, before) ?? 0) : 0
      const actualEnd = latestPercentAt(activity.id, entries, month.endIso) ?? 0
      const plannedStart = before ? plannedPercentOf(before) : 0
      const plannedEnd = plannedPercentOf(month.endIso)
      const amount = monthCosts[index] ?? 0
      const part = (kind: 'planned' | 'actual') => {
        const stored = storedTrace.get(`${activity.id}|${month.startIso}|${kind}`)
        if (stored) {
          return {
            percentStart: Number(stored.percent_start),
            percentEnd: Number(stored.percent_end),
            weight: Number(stored.weight),
            delta: Number(stored.delta_percent),
            weighted: Number(stored.weighted_progress),
            denominator: Number(stored.denominator),
            share: Number(stored.share_ratio),
            allocated: Number(stored.allocated_amount),
            basis: String(stored.basis),
          }
        }
        const start = kind === 'planned' ? plannedStart : actualStart
        const end = kind === 'planned' ? plannedEnd : actualEnd
        const weighted = kind === 'planned'
          ? (activity.plannedWeights[index] ?? 0)
          : (activity.actualWeights[index] ?? 0)
        const denominator = kind === 'planned' ? (plannedDenom[index] ?? 0) : (actualDenom[index] ?? 0)
        const floored = Math.max(0, weighted)
        return {
          percentStart: start,
          percentEnd: end,
          weight: activity.weight,
          delta: end - start,
          weighted,
          denominator,
          share: denominator > 0 ? floored / denominator : 0,
          allocated: denominator > 0 ? (amount * floored) / denominator : 0,
          basis: kind,
        }
      }
      return {
        monthStartIso: month.startIso,
        label: month.label,
        amount,
        planned: part('planned'),
        actual: part('actual'),
      }
    })
    return {
      id: activity.id,
      wbs: activity.wbs,
      name: activity.name,
      planned: allocation.planned,
      actual: allocation.actual,
      difference: allocation.difference,
      months: monthTraces,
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
