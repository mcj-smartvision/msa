/**
 * @file features/finance/lib/overhead-allocation-run.ts
 * @purpose منطق دامنه — حسابداری، هزینه، overhead و صورت‌وضعیت (overhead-allocation-run)
 * @safe-to-edit CAREFUL
 * @affects سهم بالاسری به ازای فعالیت؛ تاریخچهٔ overhead_allocations
 * @depends-on features/finance/lib/load-live-cost-inputs, features/finance/lib/overhead-schedule-months, features/schedule/lib/planned-month-weight, shared/lib/project-model/overhead, shared/lib/time/tehran
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { loadLiveCostInputs } from '@/features/finance/lib/load-live-cost-inputs'
import { parseOverheadMonthLabel } from '@/features/finance/lib/overhead-schedule-months'
import { taskBaselineDates } from '@/features/schedule/lib/leaf-activities'
import { toIsoDateOnly } from '@/features/schedule/lib/dates'
import type { DeductedWeightMonth } from '@/features/schedule/lib/monthly-deducted-weight'
import { plannedPercentWorkdays } from '@/shared/lib/project-model/progress'
import {
  allocateOverheadMonth,
  type OverheadAllocationInput,
  type OverheadAllocationKind,
} from '@/shared/lib/project-model/overhead'
import { todayTehranIso } from '@/shared/lib/time/tehran'

export type OverheadAllocationRunResult = {
  projectId: string
  months: string[]
  rowsInserted: number
  /** Months skipped because a calculation already exists (past months are never rewritten). */
  skippedMonths: string[]
  unabsorbed: Array<{ kind: OverheadAllocationKind; month: string; amount: number }>
}

function plannedPercentOn(start: string | null, finish: string | null, date: string): number {
  return plannedPercentWorkdays({ start, finish }, date, () => true)
}

/** Percent read from task_progress_updates history on or before a date (0 before the first report). */
function percentFromHistory(
  history: Array<{ date: string; percent: number }>,
  asOf: string
): number {
  let percent = 0
  for (const point of history) {
    if (point.date <= asOf) percent = Math.min(100, Math.max(0, point.percent))
    else break
  }
  return percent
}

/**
 * Work out both bases for every month and store the rows as a fresh history
 * batch. A month that already has a calculation is skipped unless
 * `forceMonths` names it or `rebuildPlanned` is set (rebaseline rebuilds
 * Planned only). The current month is always recalculated.
 */
export async function runOverheadAllocation(
  supabase: SupabaseClient,
  projectId: string,
  options: {
    userId?: string | null
    /** Month start ISO values to recalculate even when a batch exists. */
    forceMonths?: string[]
    /** Rebaseline: rebuild Planned for every month, keep Actual untouched. */
    rebuildPlanned?: boolean
    /**
     * Correction run (the one-day-activity fix): rebuild Actual for every
     * month, keep Planned untouched. The read path always prefers the newest
     * stored batch, so the corrected Actual replaces the old one on screen.
     */
    rebuildActual?: boolean
    /** A correction note stored on every row of this run (a past-month fix lands in the current month). */
    notePrefix?: string | null
  } = {}
): Promise<OverheadAllocationRunResult> {
  const today = todayTehranIso()
  const inputs = await loadLiveCostInputs(supabase, projectId, today)
  const months: DeductedWeightMonth[] = inputs.months.map((month) => {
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
  const hasBaselineById = new Map<string, boolean>()
  for (const row of inputs.taskRows) {
    baselineById.set(String(row.id), taskBaselineDates(row))
    hasBaselineById.set(String(row.id), row.has_baseline !== false)
  }
  for (const row of inputs.packageRows) {
    baselineById.set(String(row.id), {
      start: toIsoDateOnly((row.start_date as string) ?? null),
      finish: toIsoDateOnly((row.finish_date as string) ?? null),
    })
    hasBaselineById.set(String(row.id), row.has_baseline !== false)
  }

  const currentMonth = months.find((m) => m.startIso <= today && today <= m.endIso)
  const force = new Set(options.forceMonths ?? [])
  if (currentMonth) force.add(currentMonth.startIso)

  // Which (month, kind) pairs already have a stored batch. One read covers it.
  const { data: existingRows, error: existingError } = await supabase
    .from('overhead_allocations')
    .select('period_month, kind')
    .eq('project_id', projectId)
  if (existingError && !/overhead_allocations|schema cache|does not exist/i.test(existingError.message)) {
    throw new Error(existingError.message)
  }
  const done = new Set<string>()
  for (const row of (existingRows ?? []) as Array<{ period_month?: string; kind?: string }>) {
    if (row.period_month && row.kind) done.add(`${String(row.period_month).slice(0, 10)}|${row.kind}`)
  }

  const insertRows: Array<Record<string, unknown>> = []
  const skippedMonths: string[] = []
  const unabsorbed: OverheadAllocationRunResult['unabsorbed'] = []
  const stamp = new Date().toISOString()

    const buildInputs = (kind: OverheadAllocationKind): OverheadAllocationInput[][] =>
    months.map((month, index) => {
      const before = index === 0 ? null : months[index - 1]!.endIso
      return inputs.leafActivities.map((activity) => {
        const baseline = baselineById.get(activity.id) ?? {
          start: activity.start,
          finish: activity.finish,
        }
        const plannedStart = before ? plannedPercentOn(baseline.start, baseline.finish, before) : 0
        const plannedEnd = plannedPercentOn(baseline.start, baseline.finish, month.endIso)
        const plannedWindow = Boolean(
          baseline.start &&
            baseline.finish &&
            baseline.start <= month.endIso &&
            baseline.finish >= month.startIso
          )
        // Actual month comes from the supervisor's daily reports only, never
        // from activity dates: percent at month end minus month start.
        // One-day activities land in the month they were actually reported.
        const actualPercentStart = before ? percentFromHistory(activity.progressHistory, before) : 0
        const actualPercentEnd = percentFromHistory(activity.progressHistory, month.endIso)
        const row: OverheadAllocationInput = {
          activityId: activity.id,
          isLeaf: true,
          weight: activity.weight,
          hasBaseline: hasBaselineById.get(activity.id) !== false,
          inMonth:
            kind === 'actual'
              ? actualPercentEnd !== actualPercentStart ||
                activity.progressHistory.some(
                  (point) => point.date >= month.startIso && point.date <= month.endIso
                )
              : plannedWindow,
          percentStart: 0,
          percentEnd: 0,
          plannedInMonth: plannedWindow,
          plannedPercentStart: plannedStart,
          plannedPercentEnd: plannedEnd,
        }
        if (kind === 'actual') {
          row.percentStart = actualPercentStart
          row.percentEnd = actualPercentEnd
        } else {
          row.percentStart = plannedStart
          row.percentEnd = plannedEnd
        }
        return row
      })
    })

  const plannedInputs = buildInputs('planned')
  const actualInputs = buildInputs('actual')

  months.forEach((month, index) => {
    const amount = inputs.overheadMonths.find((m) => m.startIso === month.startIso)?.amountToman ?? 0
    const kinds: OverheadAllocationKind[] =
      options.rebuildPlanned && !force.has(month.startIso)
        ? ['planned']
        : options.rebuildActual && !force.has(month.startIso)
          ? ['actual']
          : ['actual', 'planned']

    for (const kind of kinds) {
      const alreadyDone = done.has(`${month.startIso}|${kind}`)
      if (
        alreadyDone &&
        !force.has(month.startIso) &&
        !options.rebuildPlanned &&
        !(options.rebuildActual && kind === 'actual')
      ) {
        if (!skippedMonths.includes(month.startIso)) skippedMonths.push(month.startIso)
        continue
      }
      const source = kind === 'actual' ? actualInputs[index]! : plannedInputs[index]!
      const rows = allocateOverheadMonth({ monthAmount: amount, kind, activities: source })
      for (const row of rows) {
        if (row.basis === 'unabsorbed') {
          unabsorbed.push({ kind, month: month.startIso, amount: row.allocatedAmount })
        }
        insertRows.push({
          project_id: projectId,
          activity_id: row.activityId,
          period_month: month.startIso,
          period_label: month.label,
          basis: row.basis,
          kind: row.kind,
          weight: row.weight,
          delta_percent: row.deltaPercent,
          weighted_progress: row.weightedProgress,
          denominator: row.denominator,
          share_ratio: row.shareRatio,
          allocated_amount: row.allocatedAmount,
          month_amount: row.monthAmount,
          percent_start: row.percentStart,
          percent_end: row.percentEnd,
          is_rounding_remainder: row.isRoundingRemainder,
          note:
            [kind === 'actual' ? 'actual-rule:v2' : null, options.notePrefix, row.note].filter(Boolean).join(' · ') ||
            null,
          calculated_by: options.userId ?? null,
          calculated_at: stamp,
        })
      }
    }
  })

  let inserted = 0
  if (insertRows.length > 0) {
    const { error, count } = await supabase
      .from('overhead_allocations')
      .insert(insertRows, { count: 'exact' })
    if (error) throw new Error(error.message)
    inserted = count ?? insertRows.length
  }

  return {
    projectId,
    months: months.map((m) => m.startIso),
    rowsInserted: inserted,
    skippedMonths,
    unabsorbed,
  }
}
