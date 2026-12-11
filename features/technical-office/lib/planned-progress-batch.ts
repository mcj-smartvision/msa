/**
 * @file features/technical-office/lib/planned-progress-batch.ts
 * @purpose منطق دامنه — دفتر فنی، تأیید پیشرفت طبق برنامه و ورود دستی (planned-progress-batch)
 * @safe-to-edit CAREFUL
 * @affects تاریخچهٔ پیشرفت و برنامهٔ زمان‌بندی
 * @depends-on shared/lib/project-model/progress, features/holidays/lib/work-calendar, features/schedule/lib/leaf-activities, features/schedule/lib/refresh-after-progress, features/holidays/lib/types
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  addDaysIso,
  countWorkdays,
  manualDailySeries,
  milestoneSeries,
  plannedDailySeries,
} from '@/shared/lib/project-model/progress'
import { siteWorkCalendar } from '@/features/holidays/lib/work-calendar'
import { holidayFromRow, type Holiday } from '@/features/holidays/lib/types'
import { isLeafTask, taskBaselineDates } from '@/features/schedule/lib/leaf-activities'
import { refreshScheduleAfterProgress } from '@/features/schedule/lib/refresh-after-progress'
import { todayTehranIso } from '@/shared/lib/time/tehran'

type Row = Record<string, unknown>

export type PlannedProgressStatus = 'ready' | 'already_confirmed' | 'conflict' | 'no_baseline'

export type PlannedPreviewRow = {
  id: string
  wbs: string | null
  name: string
  start: string
  finish: string | null
  isMilestone: boolean
  totalWorkdays: number
  /** Rows the confirmation would write, up to today. */
  plannedDays: Array<{ date: string; percent: number }>
  status: PlannedProgressStatus
  existing: {
    reportCount: number
    sources: string[]
    latestPercent: number | null
    latestDate: string | null
  } | null
  /** Final percent this batch would leave on the activity today. */
  finalPercent: number
}

export type PlannedPreview = {
  today: string
  rows: PlannedPreviewRow[]
  summary: {
    ready: number
    conflicts: number
    alreadyConfirmed: number
    noBaseline: number
    rowCount: number
  }
}

export type BatchSummary = {
  id: string
  mode: 'planned_confirmed' | 'manual'
  activityCount: number
  rowCount: number
  createdAt: string
  rolledBackAt: string | null
  note: string | null
}

const INSERT_CHUNK = 400

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

async function loadHolidays(supabase: SupabaseClient): Promise<Holiday[]> {
  const { data, error } = await supabase
    .from('holidays')
    .select('id, type, start_date, end_date, title, description, is_active, created_at')
  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) return []
    throw new Error(error.message)
  }
  return (data ?? []).map((row) => holidayFromRow(row as Row))
}

async function loadProjectTasks(supabase: SupabaseClient, projectId: string): Promise<Row[]> {
  const { data, error } = await supabase
    .from('project_tasks')
    .select('id, project_id, wbs_code, name, is_summary, is_milestone, baseline_start, baseline_finish, start_planned, finish_planned, parent_id, quantity, unit_price')
    .eq('project_id', projectId)
  if (error) throw new Error(error.message)
  return (data ?? []) as Row[]
}

type HistoryRow = {
  task_id: string
  progress_date: string
  percent_complete: number
  created_at: string | null
  source: string | null
  batch_id: string | null
}

async function loadHistory(supabase: SupabaseClient, projectId: string): Promise<HistoryRow[]> {
  const base =
    'task_id, progress_date, percent_complete, created_at'
  const withSource = await supabase
    .from('task_progress_updates')
    .select(`${base}, source, batch_id`)
    .eq('project_id', projectId)
    .order('progress_date', { ascending: true })
    .order('created_at', { ascending: true })
  if (!withSource.error) return (withSource.data ?? []) as unknown as HistoryRow[]
  if (!/source|batch_id|schema cache|does not exist/i.test(withSource.error.message)) {
    throw new Error(withSource.error.message)
  }
  const basic = await supabase
    .from('task_progress_updates')
    .select(base)
    .eq('project_id', projectId)
    .order('progress_date', { ascending: true })
    .order('created_at', { ascending: true })
  if (basic.error) throw new Error(basic.error.message)
  return ((basic.data ?? []) as unknown as HistoryRow[]).map((row) => ({
    ...row,
    source: 'supervisor',
    batch_id: null,
  }))
}

/** Preview of what the "طبق برنامه" confirmation would write. Nothing is saved here. */
export async function loadPlannedPreview(
  supabase: SupabaseClient,
  projectId: string,
  todayIso = todayTehranIso()
): Promise<PlannedPreview> {
  const [tasks, history, holidays] = await Promise.all([
    loadProjectTasks(supabase, projectId),
    loadHistory(supabase, projectId),
    loadHolidays(supabase),
  ])
  const isWorkday = siteWorkCalendar(holidays)
  const today = String(todayIso).slice(0, 10)

  const byTask = new Map<string, HistoryRow[]>()
  for (const row of history) {
    const list = byTask.get(row.task_id) ?? []
    list.push(row)
    byTask.set(row.task_id, list)
  }

  const rows: PlannedPreviewRow[] = []
  for (const task of tasks) {
    if (!isLeafTask(task, tasks, [])) continue
    const id = String(task.id)
    const wbs = task.wbs_code ? String(task.wbs_code) : null
    const baseline = taskBaselineDates(task)
    if (!baseline.start) continue

    const finish = baseline.finish
    const start = baseline.start
    const isMilestone = Boolean(task.is_milestone) || (finish != null && finish === start)
    const lastWritable = finish && finish < today ? finish : today
    const plannedDays = isMilestone
      ? milestoneSeries({ start, finish }).filter((day) => day.date <= lastWritable)
      : plannedDailySeries({ start, finish }, lastWritable, isWorkday)

    const existingRows = byTask.get(id) ?? []
    const sources = [...new Set(existingRows.map((row) => row.source ?? 'supervisor'))]
    const latest = existingRows.at(-1) ?? null
    const alreadyConfirmed = existingRows.some((row) => row.source === 'planned_confirmed')
    const conflict = existingRows.some((row) => row.source !== 'planned_confirmed')
    const started = start <= today

    let status: PlannedProgressStatus
    if (alreadyConfirmed) status = 'already_confirmed'
    else if (!started || plannedDays.length === 0) status = 'no_baseline'
    else if (conflict) status = 'conflict'
    else status = 'ready'

    // Activities that have not started by today are listed but write nothing.
    if (!started) continue

    rows.push({
      id,
      wbs,
      name: String(task.name ?? ''),
      start,
      finish,
      isMilestone,
      totalWorkdays: countWorkdays(start, finish ?? start, isWorkday),
      plannedDays,
      status,
      existing: existingRows.length
        ? {
            reportCount: existingRows.length,
            sources,
            latestPercent: latest ? round2(Number(latest.percent_complete)) : null,
            latestDate: latest ? String(latest.progress_date).slice(0, 10) : null,
          }
        : null,
      finalPercent: plannedDays.at(-1)?.percent ?? 0,
    })
  }

  rows.sort((a, b) => (a.wbs ?? '').localeCompare(b.wbs ?? '', undefined, { numeric: true }))
  return {
    today,
    rows,
    summary: {
      ready: rows.filter((row) => row.status === 'ready').length,
      conflicts: rows.filter((row) => row.status === 'conflict').length,
      alreadyConfirmed: rows.filter((row) => row.status === 'already_confirmed').length,
      noBaseline: rows.filter((row) => row.status === 'no_baseline').length,
      rowCount: rows.reduce((sum, row) => sum + row.plannedDays.length, 0),
    },
  }
}

async function insertRows(
  supabase: SupabaseClient,
  projectId: string,
  userId: string,
  batchId: string,
  rows: Array<{ taskId: string; date: string; percent: number }>,
  source: 'planned_confirmed' | 'manual'
): Promise<number> {
  const baseTime = Date.now()
  let inserted = 0
  for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
    const chunk = rows.slice(start, start + INSERT_CHUNK).map((row, offset) => ({
      project_id: projectId,
      task_id: row.taskId,
      progress_date: row.date,
      percent_complete: round2(row.percent),
      created_by: userId,
      created_at: new Date(baseTime + (start + offset)).toISOString(),
      source,
      batch_id: batchId,
      approved_by: userId,
      approved_at: new Date(baseTime).toISOString(),
    }))
    const { error } = await supabase.from('task_progress_updates').insert(chunk)
    if (error) throw new Error(error.message)
    inserted += chunk.length
  }
  return inserted
}

/** Latest percent of each task after a change, written to project_tasks so all pages agree. */
async function syncStoredPercents(
  supabase: SupabaseClient,
  projectId: string,
  taskIds: string[]
): Promise<void> {
  const now = new Date().toISOString()
  for (const taskId of taskIds) {
    const { data } = await supabase
      .from('task_progress_updates')
      .select('percent_complete')
      .eq('project_id', projectId)
      .eq('task_id', taskId)
      .order('progress_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    const percent = data ? Number(data.percent_complete) : 0
    await supabase
      .from('project_tasks')
      .update({
        percent_complete: Number.isFinite(percent) ? percent : 0,
        physical_percent_complete: Number.isFinite(percent) ? percent : 0,
        updated_at: now,
      })
      .eq('id', taskId)
      .eq('project_id', projectId)
  }
}

async function createBatch(
  supabase: SupabaseClient,
  input: {
    projectId: string
    userId: string
    mode: 'planned_confirmed' | 'manual'
    activityIds: string[]
    rowCount: number
    note: string | null
  }
): Promise<string> {
  const { data, error } = await supabase
    .from('task_progress_plan_batches')
    .insert({
      project_id: input.projectId,
      mode: input.mode,
      activity_ids: input.activityIds,
      row_count: input.rowCount,
      note: input.note,
      created_by: input.userId,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return String(data.id)
}

export type PlannedCommitResult = {
  batchId: string
  activities: number
  rows: number
  skippedConflicts: number
}

/**
 * Confirms the baseline-driven progress of the selected activities.
 * `replaceActivityIds` are the conflicting activities the user chose to replace; the others keep
 * their reports and are skipped.
 */
export async function commitPlannedBatch(
  supabase: SupabaseClient,
  input: {
    projectId: string
    userId: string
    activityIds: string[]
    replaceActivityIds?: string[]
  }
): Promise<PlannedCommitResult> {
  const preview = await loadPlannedPreview(supabase, input.projectId)
  const selected = new Set(input.activityIds)
  const replace = new Set(input.replaceActivityIds ?? [])
  let skippedConflicts = 0

  const writable = preview.rows.filter((row) => {
    if (!selected.has(row.id)) return false
    if (row.status === 'already_confirmed' || row.status === 'no_baseline') return false
    if (row.status === 'conflict' && !replace.has(row.id)) {
      skippedConflicts += 1
      return false
    }
    return row.plannedDays.length > 0
  })
  if (writable.length === 0) {
    return { batchId: '', activities: 0, rows: 0, skippedConflicts }
  }

  const flat = writable.flatMap((row) =>
    row.plannedDays.map((day) => ({ taskId: row.id, date: day.date, percent: day.percent }))
  )
  const batchId = await createBatch(supabase, {
    projectId: input.projectId,
    userId: input.userId,
    mode: 'planned_confirmed',
    activityIds: writable.map((row) => row.id),
    rowCount: flat.length,
    note: 'تأیید «طبق برنامه» از دفتر فنی',
  })
  const inserted = await insertRows(supabase, input.projectId, input.userId, batchId, flat, 'planned_confirmed')
  await syncStoredPercents(supabase, input.projectId, writable.map((row) => row.id))
  await refreshScheduleAfterProgress(supabase, input.projectId)
  return { batchId, activities: writable.length, rows: inserted, skippedConflicts }
}

export type ManualInput = {
  activityId: string
  start: string
  finish: string
  /** Final percent on the finish day; 100 when omitted. */
  finalPercent?: number | null
  /** Explicit day rows; when present the straight line is not used. */
  days?: Array<{ date: string; percent: number }>
}

/** Manual range of one activity: start, finish and the final percent, filled in a straight line. */
export async function commitManualBatch(
  supabase: SupabaseClient,
  input: { projectId: string; userId: string; activity: ManualInput }
): Promise<{ batchId: string; rows: number; activities: number }> {
  const { activity } = input
  const start = String(activity.start).slice(0, 10)
  const finish = String(activity.finish).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(finish)) {
    throw new Error('تاریخ شروع و پایان معتبر نیست')
  }
  if (finish < start) throw new Error('تاریخ پایان باید بعد از شروع باشد')

  const today = todayTehranIso()
  const holidays = await loadHolidays(supabase)
  const isWorkday = siteWorkCalendar(holidays)

  let days = activity.days?.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date)) ?? []
  if (days.length === 0) {
    const final = activity.finalPercent == null ? 100 : Math.min(100, Math.max(0, activity.finalPercent))
    days = manualDailySeries({ start, finish }, isWorkday).map((day) => ({
      date: day.date,
      percent: round2((day.percent / 100) * final),
    }))
  }
  days = days.filter((day) => day.date >= start && day.date <= finish && day.date <= today)
  if (days.length === 0) throw new Error('هیچ روز کاری برای ثبت نمانده است')

  const batchId = await createBatch(supabase, {
    projectId: input.projectId,
    userId: input.userId,
    mode: 'manual',
    activityIds: [activity.activityId],
    rowCount: days.length,
    note: `ورود دستی ${start} تا ${finish}`,
  })
  const inserted = await insertRows(
    supabase,
    input.projectId,
    input.userId,
    batchId,
    days.map((day) => ({ taskId: activity.activityId, date: day.date, percent: day.percent })),
    'manual'
  )
  await syncStoredPercents(supabase, input.projectId, [activity.activityId])
  await refreshScheduleAfterProgress(supabase, input.projectId)
  return { batchId, rows: inserted, activities: 1 }
}

/** Removes every row of one batch and restores the stored percent of its activities. */
export async function rollbackBatch(
  supabase: SupabaseClient,
  input: { projectId: string; batchId: string; userId: string }
): Promise<{ deleted: number }> {
  const { data: batch, error } = await supabase
    .from('task_progress_plan_batches')
    .select('id, activity_ids, rolled_back_at')
    .eq('id', input.batchId)
    .eq('project_id', input.projectId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!batch) throw new Error('این batch پیدا نشد')
  if (batch.rolled_back_at) throw new Error('این batch قبلاً برگشت داده شده است')

  const { data: deleted, error: deleteError } = await supabase
    .from('task_progress_updates')
    .delete()
    .eq('project_id', input.projectId)
    .eq('batch_id', input.batchId)
    .select('id')
  if (deleteError) throw new Error(deleteError.message)

  await supabase
    .from('task_progress_plan_batches')
    .update({ rolled_back_at: new Date().toISOString(), rolled_back_by: input.userId })
    .eq('id', input.batchId)
    .eq('project_id', input.projectId)

  const activityIds = Array.isArray(batch.activity_ids) ? (batch.activity_ids as string[]) : []
  await syncStoredPercents(supabase, input.projectId, activityIds)
  await refreshScheduleAfterProgress(supabase, input.projectId)
  return { deleted: (deleted ?? []).length }
}

/** Recent batches of the project, newest first. */
export async function listBatches(
  supabase: SupabaseClient,
  projectId: string
): Promise<BatchSummary[]> {
  const { data, error } = await supabase
    .from('task_progress_plan_batches')
    .select('id, mode, activity_ids, row_count, created_at, rolled_back_at, note')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) return []
    throw new Error(error.message)
  }
  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    mode: row.mode === 'manual' ? 'manual' : 'planned_confirmed',
    activityCount: Array.isArray(row.activity_ids) ? (row.activity_ids as string[]).length : 0,
    rowCount: Number(row.row_count) || 0,
    createdAt: String(row.created_at ?? ''),
    rolledBackAt: row.rolled_back_at ? String(row.rolled_back_at) : null,
    note: row.note ? String(row.note) : null,
  }))
}

/** Days of one activity from `start` to `finish` for the manual editor; nothing is saved. */
export function manualPreviewDays(
  start: string,
  finish: string,
  finalPercent: number,
  holidays: Holiday[]
): Array<{ date: string; percent: number }> {
  const series = manualDailySeries({ start, finish }, siteWorkCalendar(holidays))
  return series.map((day) => ({
    date: day.date,
    percent: round2((day.percent / 100) * Math.min(100, Math.max(0, finalPercent))),
  }))
}

/** Working days from `start` to `finish`; helper for the UI hint. */
export function workdayCount(start: string, finish: string, holidays: Holiday[]): number {
  return countWorkdays(start, finish, siteWorkCalendar(holidays))
}

export { addDaysIso }
