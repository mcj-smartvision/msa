/**
 * @file features/finance/lib/load-live-cost-inputs.ts
 * @purpose منطق دامنه — حسابداری، هزینه،overhead و صورت‌وضعیت (load-live-cost-inputs)
 * @safe-to-edit CAREFUL
 * @affects حسابداری، هزینه،overhead و صورت‌وضعیت
 * @depends-on features/workshop/lib/domain, features/schedule/lib/physical-progress, features/schedule/lib/dates, features/schedule/lib/monthly-deducted-weight, features/schedule/lib/leaf-activities, features/evm/lib/load-project-evm, features/finance/lib/employer-purchases-service, features/finance/lib/employer-purchases, features/finance/lib/overhead-months, features/finance/lib/live-workshop-cost
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { WorkshopError } from '@/features/workshop/lib/domain'
import { schedulePhysicalPercent } from '@/features/schedule/lib/physical-progress'
import { toIsoDateOnly } from '@/features/schedule/lib/dates'
import { enumerateProjectJalaliMonths, projectDateSpan } from '@/features/schedule/lib/monthly-deducted-weight'
import { taskCurrentDates as taskDates } from '@/features/schedule/lib/leaf-activities'
import { buildActivities as buildEvmActivities } from '@/features/evm/lib/load-project-evm'
import { listEmployerPurchases } from '@/features/finance/lib/employer-purchases-service'
import type { EmployerPurchase } from '@/features/finance/lib/employer-purchases'
import { loadOverheadMonths } from '@/features/finance/lib/overhead-months'
import type { OverheadMonthAmount } from '@/features/finance/lib/live-workshop-cost'
import type { CostActivity } from '@/features/finance/lib/workshop-cost-curve'
import { estimateFromRow } from '@/features/manager/lib/cost-estimate'

type Row = Record<string, unknown>

export interface LiveCostInputs {
  taskRows: Row[]
  packageRows: Row[]
  evm: ReturnType<typeof buildEvmActivities>
  /** Leaf activities with contract value and progress history (the contractor part of the cost). */
  leafActivities: CostActivity[]
  /** Leaf activities plus parent activities that only carry employer-purchase shares. */
  activities: CostActivity[]
  purchases: EmployerPurchase[]
  /** Recorded overhead months (empty when the workbook has none). */
  overheadMonths: OverheadMonthAmount[]
  /** Overhead months, or zero-amount Jalali months from the project start when none are recorded. */
  months: OverheadMonthAmount[]
  /** The manual BAC from the estimate page; null when the manager has not entered one. */
  estimateBac: number | null
}

async function loadPurchases(supabase: SupabaseClient, projectId: string): Promise<EmployerPurchase[]> {
  try {
    return await listEmployerPurchases(supabase, projectId)
  } catch (error) {
    if (error instanceof Error && /employer_purchase|schema cache|does not exist/i.test(error.message)) return []
    throw error
  }
}

/** One supervisor report page (1000 rows) of tasks or packages. Missing table = no history. */
async function loadProgressPage(
  supabase: SupabaseClient,
  table: 'task_progress_updates' | 'package_progress_updates',
  idColumn: 'task_id' | 'package_id',
  projectId: string,
  from: number
): Promise<{ rows: Row[]; missing: boolean }> {
  const { data, error } = await supabase
    .from(table)
    .select(`${idColumn}, progress_date, percent_complete, created_at`)
    .eq('project_id', projectId)
    .order('progress_date', { ascending: true })
    .order('created_at', { ascending: true })
    .range(from, from + 999)
  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) return { rows: [], missing: true }
    throw new WorkshopError(
      'VALIDATION',
      `خواندن پیشرفت از ${table} نشد: ${error.message}`
    )
  }
  return { rows: (data ?? []) as Row[], missing: false }
}

/**
 * Supervisor daily-report history for tasks AND workshop packages, one entry
 * per activity and day (the later `created_at` wins — same rule as the
 * schedule history). Tasks and packages keep separate id spaces here;
 * callers look up by their own activity id, so a package id can never be
 * read as a task id.
 */
export async function loadSupervisorProgressHistory(
  supabase: SupabaseClient,
  projectId: string
): Promise<Map<string, Array<{ date: string; percent: number }>>> {
  const byId = new Map<string, Array<{ date: string; percent: number; savedAt: string }>>()
  const add = (rawId: unknown, dateRaw: unknown, percentRaw: unknown, savedAtRaw: unknown) => {
    const id = String(rawId ?? '').trim()
    const date = toIsoDateOnly((dateRaw as string) ?? null)
    const percent = Number(percentRaw)
    if (!id || !date || !Number.isFinite(percent)) return
    const savedAt = String(savedAtRaw ?? '')
    const list = byId.get(id) ?? []
    const existing = list.findIndex((p) => p.date === date)
    if (existing >= 0 && (list[existing]?.savedAt ?? '') > savedAt) return
    const entry = { date, percent, savedAt }
    if (existing >= 0) list[existing] = entry
    else list.push(entry)
    byId.set(id, list)
  }
  for (const [table, idColumn] of [
    ['task_progress_updates', 'task_id'],
    ['package_progress_updates', 'package_id'],
  ] as const) {
    for (let from = 0; ; from += 1000) {
      const { rows, missing } = await loadProgressPage(supabase, table, idColumn, projectId, from)
      if (missing) break
      for (const row of rows) add(row[idColumn], row.progress_date, row.percent_complete, row.created_at)
      if (rows.length < 1000) break
    }
  }
  return new Map(
    [...byId.entries()].map(([id, list]) => [
      id,
      list
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ date, percent }) => ({ date, percent })),
    ])
  )
}

/** Everything the live workshop cost model reads; the caller has already authorized project access. */
export async function loadLiveCostInputs(
  supabase: SupabaseClient,
  projectId: string,
  todayIso: string
): Promise<LiveCostInputs> {
  const [
    overheadMonths,
    { data: tasks, error: taskError },
    { data: packages, error: packageError },
    progressById,
    project,
    purchases,
    estimateRes,
  ] = await Promise.all([
    loadOverheadMonths(supabase, projectId),
    supabase.from('project_tasks').select('*').eq('project_id', projectId),
    supabase.from('workshop_packages').select('*').eq('project_id', projectId),
    // Supervisor daily reports: tasks and packages alike (packages included so
    // a package activity shows its real earned weight — it was invisible before).
    loadSupervisorProgressHistory(supabase, projectId),
    supabase.from('projects').select('budget').eq('id', projectId).maybeSingle(),
    loadPurchases(supabase, projectId),
    supabase.from('project_cost_estimates').select('*').eq('project_id', projectId).maybeSingle(),
  ])

  if (taskError) throw new WorkshopError('VALIDATION', taskError.message)
  if (packageError) throw new WorkshopError('VALIDATION', packageError.message)

  const historyById = progressById

  const taskRows = (tasks ?? []) as Row[]
  const packageRows = (packages ?? []) as Row[]
  const tasksById = new Map(taskRows.map((row) => [String(row.id), row]))
  const packagesById = new Map(packageRows.map((row) => [String(row.id), row]))
  const projectBudget = project.data?.budget != null ? Number(project.data.budget) : null
  const evm = buildEvmActivities(taskRows, packageRows, projectBudget)

  // BAC is the manual value from the estimate page only. No BAC → no PV/EV line.
  let estimateBac: number | null = null
  try {
    const estimateRow = estimateRes?.data ? estimateFromRow(estimateRes.data as Record<string, unknown>) : null
    const storedBac = estimateRow?.bacValue ?? null
    estimateBac = storedBac != null && storedBac > 0 ? storedBac : null
  } catch {
    estimateBac = null
  }

  const leafActivities: CostActivity[] = evm.activities.map((a) => {
    const pkg = a.kind === 'package' ? packagesById.get(a.id) : undefined
    const dates = pkg
      ? {
          start: toIsoDateOnly((pkg.start_date as string) ?? null),
          finish: toIsoDateOnly((pkg.finish_date as string) ?? null),
        }
      : taskDates(tasksById.get(a.id) ?? {})
    return {
      ...a,
      contractValue: a.quantity * a.unitPrice,
      currentPercent: a.physicalPercent,
      start: dates.start,
      finish: dates.finish,
      progressHistory: historyById.get(a.id) ?? [],
    }
  })

  // Purchases may be shared to an activity whose packages are the leaves; it carries no contract value or weight of its own.
  const activities = [...leafActivities]
  const known = new Set(activities.map((a) => a.id))
  for (const taskId of new Set(purchases.flatMap((p) => p.allocations.map((al) => al.taskId)))) {
    const row = taskId && !known.has(taskId) ? tasksById.get(taskId) : undefined
    if (!row) continue
    const dates = taskDates(row)
    known.add(taskId!)
    activities.push({
      id: taskId!,
      name: String(row.name ?? ''),
      wbs: row.wbs_code ? String(row.wbs_code) : null,
      budget: 0,
      weight: 0,
      baselineStart: null,
      baselineFinish: null,
      physicalPercent: schedulePhysicalPercent(row) ?? 0,
      contractValue: 0,
      currentPercent: schedulePhysicalPercent(row) ?? 0,
      start: dates.start,
      finish: dates.finish,
      progressHistory: historyById.get(taskId!) ?? [],
    })
  }

  const span = projectDateSpan(leafActivities.map((a) => ({ startDate: a.start, finishDate: a.finish })))
  const start = span.start ?? overheadMonths[0]?.startIso ?? todayIso
  const months =
    overheadMonths.length > 0
      ? overheadMonths
      : enumerateProjectJalaliMonths(start, todayIso).map((month) => ({
          startIso: month.startIso,
          endIso: month.endIso,
          label: month.label,
          amountToman: 0,
        }))

  return { taskRows, packageRows, evm, leafActivities, activities, purchases, overheadMonths, months, estimateBac }
}
