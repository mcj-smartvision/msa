/**
 * @file app/api/supervisor/daily-progress/route.ts
 * @purpose ماژول — مسیرها و layout (route)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/schedule/lib/refresh-after-progress, features/site-ops/lib/auth, features/supervisor/lib/daily-report-activities, features/supervisor/lib/persist-daily-progress, features/supervisor/lib/persist-daily-report-meta, features/weather/lib/report-stamp, features/workshop/lib/domain, features/workshop/lib/service
 */

import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { processOutbox } from '@/features/notifications/lib/outbox'
import { queueEvent } from '@/features/notifications/lib/notify'
import {
  dailyReportMessage,
  formatTehranTime,
  reportLink,
  type RichDailyActivityLine,
} from '@/features/notifications/lib/templates'
import { refreshScheduleAfterProgress } from '@/features/schedule/lib/refresh-after-progress'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import { getProjectProgressSettings } from '@/features/supervisor/lib/progress-settings'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { parseDailyReportActivityRef } from '@/features/supervisor/lib/daily-report-activities'
import { persistSupervisorPhysicalProgress } from '@/features/supervisor/lib/persist-daily-progress'
import { fetchDailyReportMeta, upsertDailyReportMeta } from '@/features/supervisor/lib/persist-daily-report-meta'
import { parseWeatherSnapshot } from '@/features/weather/lib/report-stamp'
import { WorkshopError } from '@/features/workshop/lib/domain'
import { sendAlert } from '@/shared/lib/monitoring/alert'
import { workshopErrorResponse } from '@/features/workshop/lib/service'

/**
 * GET /api/supervisor/daily-progress?projectId=
 * Physical percents saved from the site supervisor daily report.
 */
export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) {
      return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    }
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)

    const updates = []
    const pageSize = 1000
    let from = 0
    for (;;) {
      const { data, error } = await supabase
        .from('task_progress_updates')
        .select('task_id, progress_date, percent_complete, created_at, source, batch_id, approved_at')
        .eq('project_id', projectId)
        .order('progress_date', { ascending: true })
        .order('created_at', { ascending: true })
        .range(from, from + pageSize - 1)
      if (error) {
        if (/task_progress_updates|schema cache|does not exist/i.test(error.message)) {
          return NextResponse.json({ updates: [], packageUpdates: [] })
        }
        throw new Error(error.message)
      }
      const batch = data ?? []
      updates.push(...batch)
      if (batch.length < pageSize) break
      from += pageSize
    }

    // Package history is optional until migration 99 is applied.
    const { data: packageRows, error: packageError } = await supabase
      .from('package_progress_updates')
      .select('package_id, progress_date, percent_complete, created_at, source, batch_id, approved_at')
      .eq('project_id', projectId)
      .order('progress_date', { ascending: true })
      .order('created_at', { ascending: true })
    const packageUpdates = packageError ? [] : packageRows ?? []

    let notes: Record<string, string> = {}
    let weather: Record<string, unknown> = {}
    let statusByDate: Record<string, 'submitted' | 'approved'> = {}
    try {
      const meta = await fetchDailyReportMeta(supabase, projectId)
      notes = meta.notes
      weather = meta.weather
      statusByDate = meta.statusByDate
    } catch {
      notes = {}
      weather = {}
      statusByDate = {}
    }

    return NextResponse.json({ updates, packageUpdates, notes, weather, statusByDate })
  } catch (error) {
    if (error instanceof WorkshopError) return workshopErrorResponse(error)
    const message = error instanceof Error ? error.message : 'خواندن گزارش روزانه ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * After a day's report is removed, the activity's stored percent goes back to its latest remaining
 * report. With no report left the stored (e.g. imported) percent is kept as is.
 */
async function restoreLatestReportedPercent(
  supabase: ReturnType<typeof createClient>,
  projectId: string,
  ref: ReturnType<typeof parseDailyReportActivityRef>
) {
  const isPackage = ref.kind === 'package'
  const { data: latest } = await supabase
    .from(isPackage ? 'package_progress_updates' : 'task_progress_updates')
    .select('percent_complete')
    .eq('project_id', projectId)
    .eq(isPackage ? 'package_id' : 'task_id', ref.entityId)
    .order('progress_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!latest) return
  const pct = Number(latest.percent_complete)
  const now = new Date().toISOString()

  if (!isPackage) {
    await supabase
      .from('project_tasks')
      .update({ percent_complete: pct, physical_percent_complete: pct, updated_at: now })
      .eq('id', ref.entityId)
      .eq('project_id', projectId)
    return
  }
  const { data: pkg } = await supabase
    .from('workshop_packages')
    .select('schedule_fields')
    .eq('id', ref.entityId)
    .eq('project_id', projectId)
    .maybeSingle()
  if (!pkg) return
  const fields =
    pkg.schedule_fields && typeof pkg.schedule_fields === 'object'
      ? { ...(pkg.schedule_fields as Record<string, unknown>) }
      : {}
  fields.percent_complete = pct
  fields.physical_percent_complete = pct
  await supabase
    .from('workshop_packages')
    .update({ schedule_fields: fields, updated_at: now })
    .eq('id', ref.entityId)
    .eq('project_id', projectId)
}

/**
 * DELETE /api/supervisor/daily-progress
 * Body: { projectId, deletions: [{ activityId, reportDate }] }
 * Removes the progress history of those activities on those days.
 */
export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json()
    const projectId = String(body.projectId ?? '')
    const deletions = (Array.isArray(body.deletions) ? body.deletions : [])
      .map((row: Record<string, unknown>) => ({
        ref: parseDailyReportActivityRef(String(row.activityId ?? '')),
        reportDate: String(row.reportDate ?? ''),
      }))
      .filter((d: { ref: { entityId: string }; reportDate: string }) => d.ref.entityId && /^\d{4}-\d{2}-\d{2}$/.test(d.reportDate))
    if (!projectId) {
      return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    }
    if (deletions.length === 0) {
      return NextResponse.json({ error: 'deletions خالی است' }, { status: 400 })
    }

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const settings = await getProjectProgressSettings(supabase, projectId)
    if (settings.historyReadOnly && !(await isSystemAdmin(supabase, user.id))) {
      return NextResponse.json({ error: 'تاریخچهٔ پیشرفت در این پروژه فقط خواندنی است' }, { status: 403 })
    }

    let deleted = 0
    for (const { ref, reportDate } of deletions) {
      const table = ref.kind === 'package' ? 'package_progress_updates' : 'task_progress_updates'
      const column = ref.kind === 'package' ? 'package_id' : 'task_id'
      const { data, error } = await supabase
        .from(table)
        .delete()
        .eq('project_id', projectId)
        .eq(column, ref.entityId)
        .eq('progress_date', reportDate)
        .select('id')
      if (error) throw new Error(error.message)
      if ((data ?? []).length === 0) {
        const { count } = await supabase
          .from(table)
          .select('id', { count: 'exact', head: true })
          .eq('project_id', projectId)
          .eq(column, ref.entityId)
          .eq('progress_date', reportDate)
        if (count) {
          throw new Error(
            ref.kind === 'package'
              ? 'حذف گزارش زیرشاخه‌ها هنوز در دیتابیس فعال نشده است؛ فایل database/102-package-progress-delete.sql را یک بار در Supabase SQL Editor اجرا کنید.'
              : 'حذف گزارش در دیتابیس مجاز نیست.'
          )
        }
      }
      deleted += (data ?? []).length
      if ((data ?? []).length > 0) await restoreLatestReportedPercent(supabase, projectId, ref)
    }

    await refreshScheduleAfterProgress(supabase, projectId)
    return NextResponse.json({ ok: true, deleted })
  } catch (error) {
    if (error instanceof WorkshopError) return workshopErrorResponse(error)
    const message = error instanceof Error ? error.message : 'حذف گزارش ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/** Read the percent stored before this save — the "prev" side of the rich Telegram message. */
async function readPreviousPercents(
  supabase: ReturnType<typeof createClient>,
  projectId: string,
  updates: Array<{ activityId: string; percentComplete: number }>
): Promise<Map<string, number | null>> {
  const previous = new Map<string, number | null>()
  const scheduleIds: string[] = []
  const packageIds: string[] = []
  for (const update of updates) {
    const ref = parseDailyReportActivityRef(update.activityId)
    if (ref.kind === 'schedule') scheduleIds.push(ref.entityId)
    else if (ref.kind === 'package') packageIds.push(ref.entityId)
    else {
      scheduleIds.push(ref.entityId)
      packageIds.push(ref.entityId)
    }
  }

  const [tasksRes, packagesRes] = await Promise.all([
    scheduleIds.length
      ? supabase
          .from('project_tasks')
          .select('id, percent_complete, physical_percent_complete')
          .eq('project_id', projectId)
          .in('id', [...new Set(scheduleIds)])
      : Promise.resolve({ data: [] as never[], error: null }),
    packageIds.length
      ? supabase
          .from('workshop_packages')
          .select('id, schedule_fields')
          .eq('project_id', projectId)
          .in('id', [...new Set(packageIds)])
      : Promise.resolve({ data: [] as never[], error: null }),
  ])

  const taskPercent = new Map<string, number>()
  for (const row of (tasksRes.data ?? []) as Array<{
    id: string
    percent_complete?: number | null
    physical_percent_complete?: number | null
  }>) {
    const value = row.physical_percent_complete ?? row.percent_complete
    if (value != null && Number.isFinite(Number(value))) taskPercent.set(String(row.id), Number(value))
  }
  const packagePercent = new Map<string, number>()
  for (const row of (packagesRes.data ?? []) as Array<{
    id: string
    schedule_fields?: Record<string, unknown> | null
  }>) {
    const fields = row.schedule_fields ?? {}
    const value = fields.physical_percent_complete ?? fields.percent_complete
    if (value != null && Number.isFinite(Number(value))) packagePercent.set(String(row.id), Number(value))
  }

  for (const update of updates) {
    const ref = parseDailyReportActivityRef(update.activityId)
    const value =
      ref.kind === 'package'
        ? packagePercent.get(ref.entityId)
        : ref.kind === 'schedule'
          ? taskPercent.get(ref.entityId)
          : (packagePercent.get(ref.entityId) ?? taskPercent.get(ref.entityId))
    previous.set(update.activityId, value ?? null)
  }
  return previous
}

type PaceRow = {
  pace_status?: string | null
  pace_ratio?: number | null
  alert_quadrant?: string | null
  is_critical?: boolean | null
  total_float_days?: number | null
}

function planStatusFromPace(row: PaceRow | null | undefined): { line: string | null; behind: boolean } {
  if (!row) return { line: null, behind: false }
  const status = row.pace_status
  if (status !== 'good' && status !== 'warning' && status !== 'bad') {
    return { line: null, behind: false }
  }
  const critical =
    row.alert_quadrant === 'urgent' ||
    row.is_critical === true ||
    (row.total_float_days != null && Number(row.total_float_days) <= 0)
  if (status === 'bad' && critical) {
    return { line: '🔴 عقب‌تر از برنامه (بحرانی)', behind: true }
  }
  if (status === 'bad') return { line: '🔴 عقب‌تر از برنامه (بحرانی)', behind: true }
  if (status === 'warning') return { line: '🟠 کمی عقب‌تر از برنامه', behind: true }
  return { line: '✅ طبق برنامه', behind: false }
}

function buildRichActivities(
  updates: Array<{ activityId: string; percentComplete: number }>,
  previous: Map<string, number | null>,
  names: Map<string, { name: string; wbs: string | null }>,
  paceByTask: Map<string, PaceRow>,
  parentTaskByPackage: Map<string, string | null> = new Map()
): RichDailyActivityLine[] {
  return updates.map((update) => {
    const ref = parseDailyReportActivityRef(update.activityId)
    const meta = names.get(ref.entityId)
    const parentPace =
      ref.kind === 'package'
        ? (() => {
            const parentId = parentTaskByPackage.get(ref.entityId)
            return parentId ? paceByTask.get(parentId) ?? null : null
          })()
        : null
    const ownPace = ref.kind === 'package' ? null : paceByTask.get(ref.entityId) ?? null
    const plan = planStatusFromPace(parentPace ?? ownPace)
    return {
      wbs: meta?.wbs ?? null,
      name: meta?.name?.trim() || 'فعالیت',
      prevPercent: previous.get(update.activityId) ?? null,
      newPercent: Number.isFinite(update.percentComplete)
        ? Math.min(100, Math.max(0, update.percentComplete))
        : 0,
      planStatusLine: plan.line,
      isBehindOrCritical: plan.behind,
    }
  })
}

/**
 * POST /api/supervisor/daily-progress
 * Body: { projectId, reportDate?, updates: [{ activityId, percentComplete }] }
 * Writes physical progress into project_tasks / workshop_packages for schedule EDIT + SEND.
 */
export async function POST(request: NextRequest) {
  let projectId = ''
  try {
    const body = await request.json()
    projectId = String(body.projectId ?? '')
    const reportDate =
      typeof body.reportDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.reportDate)
        ? body.reportDate
        : new Date().toISOString().slice(0, 10)
    const rawUpdates = Array.isArray(body.updates) ? body.updates : []
    const note = typeof body.note === 'string' ? body.note : null
    const weather = parseWeatherSnapshot(body.weather)

    if (!projectId) {
      return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    }
    if (rawUpdates.length === 0 && !note && !weather) {
      return NextResponse.json({ error: 'updates خالی است' }, { status: 400 })
    }

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const settings = await getProjectProgressSettings(supabase, projectId)
    if (settings.historyReadOnly && !(await isSystemAdmin(supabase, user.id))) {
      return NextResponse.json({ error: 'تاریخچهٔ پیشرفت در این پروژه فقط خواندنی است' }, { status: 403 })
    }

    const updates = rawUpdates.map((row: Record<string, unknown>) => ({
      activityId: String(row.activityId ?? ''),
      percentComplete: Number(row.percentComplete),
      reportDate,
    }))

    // Capture the percent before this save so the Telegram message can show before → after.
    let previousPercents = new Map<string, number | null>()
    try {
      previousPercents = await readPreviousPercents(supabase, projectId, updates)
    } catch (prevError) {
      console.error('[supervisor/daily-progress] previous percents', prevError)
      previousPercents = new Map(updates.map((u) => [u.activityId, null]))
    }

    // Monitoring: invalid progress values
    for (const u of updates) {
      if (u.percentComplete > 100 || u.percentComplete < 0) {
        sendAlert({
          severity: 'warning',
          source: 'progress',
          title: `درصد پیشرفت نامعتبر (${u.percentComplete}%)`,
          details: `activityId=${u.activityId}, reportDate=${reportDate}`,
          projectId,
          dedupeKey: `progress:invalid:${projectId}:${u.activityId}:${reportDate}`,
        })
      }
    }

    const result = await persistSupervisorPhysicalProgress(supabase, projectId, user.id, updates)

    try {
      await upsertDailyReportMeta(supabase, {
        projectId,
        supervisorId: user.id,
        reportDate,
        note,
        weather,
      })
    } catch (metaError) {
      console.error('[supervisor/daily-progress] weather snapshot', metaError)
    }

    const dedupeKey = `daily_report:${projectId}:${user.id}:${reportDate}`

    // Queue first (database write only, no Telegram call), then answer the
    // supervisor. processOutbox sends/edits in the background; the cron
    // retries anything left pending. A Telegram failure never reaches here.
    try {
      const service = createServiceClient()
      const link = reportLink(projectId, reportDate)
      const replyMarkup = { inline_keyboard: [[{ text: 'مشاهده کامل گزارش', url: link }]] }
      const [projectRes, actorRes, photoCountRes, paceTasksRes, allTasksRes, monthlyRes] = await Promise.all([
        service.from('projects').select('name').eq('id', projectId).maybeSingle(),
        service.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
        service
          .from('daily_report_photos')
          .select('id', { count: 'exact', head: true })
          .eq('project_id', projectId)
          .eq('report_date', reportDate),
        service
          .from('project_tasks')
          .select('id, name, wbs_code, pace_status, pace_ratio, alert_quadrant, is_critical, total_float_days')
          .eq('project_id', projectId),
        service
          .from('project_tasks')
          .select('id, percent_complete, physical_percent_complete, schedule_weight, physical_weight, is_summary, is_approved')
          .eq('project_id', projectId),
        service
          .from('monthly_project_progress')
          .select('earned_cumulative')
          .eq('project_id', projectId)
          .order('month', { ascending: false })
          .limit(1),
      ])
      const projectRow = projectRes.data as { name?: string } | null
      const actorRow = actorRes.data as { full_name?: string } | null
      const photoCount = photoCountRes.error ? 0 : photoCountRes.count ?? 0

      const names = new Map<string, { name: string; wbs: string | null }>()
      const paceByTask = new Map<string, PaceRow>()
      for (const row of (paceTasksRes.data ?? []) as Array<PaceRow & {
        id: string
        name?: string | null
        wbs_code?: string | null
      }>) {
        names.set(String(row.id), { name: String(row.name ?? 'فعالیت'), wbs: row.wbs_code ?? null })
        paceByTask.set(String(row.id), row)
      }
      const parentTaskByPackage = new Map<string, string | null>()

      const packageIds = [
        ...new Set(
          updates
            .map((u) => parseDailyReportActivityRef(u.activityId))
            .filter((r) => r.kind === 'package')
            .map((r) => r.entityId)
        ),
      ]
      if (packageIds.length > 0) {
        const { data: packageRows } = await service
          .from('workshop_packages')
          .select('id, name, wbs_code, project_task_id')
          .eq('project_id', projectId)
          .in('id', packageIds)
        for (const row of (packageRows ?? []) as Array<{
          id: string
          name?: string | null
          wbs_code?: string | null
          project_task_id?: string | null
        }>) {
          const parent = row.project_task_id ? names.get(String(row.project_task_id)) : undefined
          names.set(String(row.id), {
            name: String(row.name ?? parent?.name ?? 'فعالیت'),
            wbs: row.wbs_code ?? parent?.wbs ?? null,
          })
          parentTaskByPackage.set(String(row.id), row.project_task_id ? String(row.project_task_id) : null)
        }
      }

      const rich = buildRichActivities(updates, previousPercents, names, paceByTask, parentTaskByPackage)

      let projectPercent: number | null = null
      let prevProjectPercent: number | null = null
      const monthlyLatest = monthlyRes.data?.[0] as { earned_cumulative?: number | null } | undefined
      if (!monthlyRes.error && monthlyLatest?.earned_cumulative != null) {
        projectPercent = Number(monthlyLatest.earned_cumulative)
      }
      const leafTasks = ((allTasksRes.data ?? []) as Array<{
        id: string
        percent_complete?: number | null
        physical_percent_complete?: number | null
        schedule_weight?: number | null
        physical_weight?: number | null
        is_summary?: boolean | null
        is_approved?: boolean | null
      }>).filter((t) => !t.is_summary)
      if (leafTasks.length > 0) {
        const computeWeighted = (
          mode: 'current' | 'previous'
        ): number | null => {
          let totalWeight = 0
          let weighted = 0
          for (const task of leafTasks) {
            const weight = Number(task.physical_weight ?? task.schedule_weight) || 0
            if (weight <= 0) continue
            const currentPct = Number(task.physical_percent_complete ?? task.percent_complete) || 0
            let pct = currentPct
            if (mode === 'previous') {
              for (const update of updates) {
                const ref = parseDailyReportActivityRef(update.activityId)
                if (ref.entityId !== String(task.id)) continue
                const prev = previousPercents.get(update.activityId)
                if (prev != null && Number.isFinite(prev)) {
                  pct = prev
                  break
                }
              }
            }
            totalWeight += weight
            weighted += weight * Math.min(100, Math.max(0, pct))
          }
          return totalWeight > 0 ? weighted / totalWeight : null
        }
        const weightedNow = computeWeighted('current')
        const weightedPrev = computeWeighted('previous')
        if (projectPercent == null) projectPercent = weightedNow
        if (weightedPrev != null && (weightedNow == null || Math.abs(weightedPrev - weightedNow) > 1e-9)) {
          prevProjectPercent = weightedPrev
        }
        if (projectPercent == null && weightedPrev != null) projectPercent = weightedPrev
      }

      // Is this a re-submit of the same day? Then edit, don't send anew.
      const { data: existingOutbox } = await service
        .from('notification_outbox')
        .select('id, telegram_message_id')
        .eq('dedupe_key', dedupeKey)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      const isResubmit = Boolean(existingOutbox)

      const text = dailyReportMessage({
        projectName: projectRow?.name ?? 'پروژه',
        actorName: actorRow?.full_name?.trim() || user.email || 'عضو',
        reportDate,
        activityCount: updates.length,
        updatedCount: result.updatedTasks + result.updatedPackages,
        activities: rich,
        totalActivityCount: updates.length,
        projectPercent,
        prevProjectPercent,
        note: note?.trim() || null,
        photoCount: photoCount > 0 ? photoCount : null,
        editedAtTime: isResubmit ? formatTehranTime() : null,
      })

      await queueEvent(service, {
        eventType: 'daily_report',
        projectId,
        actorId: user.id,
        text,
        link,
        dedupeKey,
        replyMarkup,
        editOnDuplicate: true,
        queueTimeoutMs: 1500,
      })
      // Send inline with a short budget: on Vercel a fire-and-forget promise
      // is frozen once the response is returned (the row would stay pending
      // until the daily cron). Awaiting here keeps the supervisor's answer
      // fast (Telegram is capped by the budget) and reliable. A Telegram
      // failure never reaches the supervisor: anything left stays pending.
      await processOutbox(service, 40, { dedupeKey, budgetMs: 3_000 }).catch((sendError) => {
        console.error('[supervisor/daily-progress] outbox send', sendError)
      })
    } catch (notifyError) {
      console.error('[supervisor/daily-progress] notify queue', notifyError)
      try {
        sendAlert({
          severity: 'warning',
          source: 'telegram-outbox',
          title: 'صف پیام گزارش روزانه ساخته نشد',
          details: notifyError instanceof Error ? notifyError.message.slice(0, 300) : 'unknown',
          projectId,
          dedupeKey: 'telegram:daily-report:queue-failed',
        })
      } catch {
        /* monitoring optional */
      }
    }
    return NextResponse.json({
      ok: true,
      reportDate,
      ...result,
    })
  } catch (error) {
    if (error instanceof WorkshopError) return workshopErrorResponse(error)
    const message = error instanceof Error ? error.message : 'ذخیره پیشرفت ناموفق بود'
    console.error('[supervisor/daily-progress]', message, error)
    try {
      sendAlert({
        severity: 'warning',
        source: 'progress',
        title: 'شکست ثبت پیشرفت',
        details: message,
        projectId,
        dedupeKey: `progress:fail:${projectId}:${message.slice(0, 60)}`,
      })
    } catch {
      /* ignore */
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
