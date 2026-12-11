/**
 * @file shared/lib/project-model/progress.ts
 * @purpose منطق دامنه — مدل مشترک فعالیت، وزن و پیشرفت پروژه (progress)
 * @safe-to-edit YES
 * @affects پیشرفت فعالیت‌ها در همهٔ صفحه‌ها
 * @depends-on nothing
 */

/**
 * Progress rules shared by every page:
 * - task_progress_updates is the only source. No interpolation, no stored percent.
 * - Two rows for one activity and day: the later `savedAt` wins.
 * - A parent percent is the weighted average of its children.
 */

export type ProgressEntry = {
  activityId: string
  reportDate: string
  percentComplete: number
  savedAt?: string | null
}

export type WorkdayCalendar = (iso: string) => boolean

const DAY_MS = 86_400_000

export function addDaysIso(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/** Rows of one activity, one per day, the latest saved wins, oldest day first. */
export function entriesByDay(activityId: string, entries: ProgressEntry[]): ProgressEntry[] {
  const byDate = new Map<string, ProgressEntry>()
  for (const entry of entries) {
    if (entry.activityId !== activityId) continue
    const date = String(entry.reportDate ?? '').slice(0, 10)
    if (!date) continue
    const prev = byDate.get(date)
    if (prev && (prev.savedAt ?? '') > (entry.savedAt ?? '')) continue
    byDate.set(date, { ...entry, reportDate: date })
  }
  return [...byDate.values()].sort((a, b) => a.reportDate.localeCompare(b.reportDate))
}

/** Last reported percent on or before `date`; null when the activity has no report by then. */
export function latestPercentAt(
  activityId: string,
  entries: ProgressEntry[],
  date: string
): number | null {
  const hit = entriesByDay(activityId, entries)
    .filter((entry) => entry.reportDate <= date)
    .at(-1)
  if (!hit) return null
  return Math.min(100, Math.max(0, Number(hit.percentComplete) || 0))
}

/** Workdays from start to finish, both ends included. */
export function countWorkdays(start: string, finish: string, isWorkday: WorkdayCalendar): number {
  let count = 0
  for (let day = start; day <= finish; day = addDaysIso(day, 1)) {
    if (isWorkday(day)) count += 1
  }
  return count
}

/**
 * Planned percent of a window on a date, counted in working days.
 * Day 1 is one working day of progress; the finish day is 100. Before the start it is 0.
 * A missing finish means a one-day window.
 */
export function plannedPercentWorkdays(
  window: { start: string | null | undefined; finish: string | null | undefined },
  asOf: string,
  isWorkday: WorkdayCalendar
): number {
  const start = window.start ? String(window.start).slice(0, 10) : null
  if (!start) return 0
  const finish = window.finish ? String(window.finish).slice(0, 10) : start
  const day = String(asOf).slice(0, 10)
  if (day < start) return 0
  if (day >= finish) return 100
  const total = countWorkdays(start, finish, isWorkday)
  if (total <= 0) return 100
  return Math.min(100, (countWorkdays(start, day, isWorkday) / total) * 100)
}

/**
 * Cumulative percent of each working day from `start` to `lastDay`.
 * percent = 100 × passed working days ÷ all working days of the window.
 * A past finish reaches 100 on its finish day; a running activity stops at today's percent.
 */
export function plannedDailySeries(
  window: { start: string; finish: string | null | undefined },
  lastDay: string,
  isWorkday: WorkdayCalendar
): Array<{ date: string; percent: number }> {
  const start = String(window.start).slice(0, 10)
  const finish = window.finish ? String(window.finish).slice(0, 10) : start
  const end = finish < lastDay ? finish : lastDay
  if (end < start) return []
  const total = countWorkdays(start, finish, isWorkday)
  if (total <= 0) return []
  const rows: Array<{ date: string; percent: number }> = []
  let passed = 0
  for (let day = start; day <= end; day = addDaysIso(day, 1)) {
    if (!isWorkday(day)) continue
    passed += 1
    rows.push({ date: day, percent: round2((passed / total) * 100) })
  }
  return rows
}

/** Straight line between two dates: a percent for each working day, start included. */
export function manualDailySeries(
  window: { start: string; finish: string },
  isWorkday: WorkdayCalendar
): Array<{ date: string; percent: number }> {
  const start = String(window.start).slice(0, 10)
  const finish = String(window.finish).slice(0, 10)
  if (finish < start) return []
  const days: string[] = []
  for (let day = start; day <= finish; day = addDaysIso(day, 1)) {
    if (isWorkday(day)) days.push(day)
  }
  if (days.length === 0) return []
  if (days.length === 1) return [{ date: days[0]!, percent: 100 }]
  return days.map((date, index) => ({
    date,
    percent: round2(((index + 1) / days.length) * 100),
  }))
}

/** Milestone dates: 0 on the start day, 100 on its own date (the finish). */
export function milestoneSeries(window: { start: string; finish: string | null | undefined }): Array<{
  date: string
  percent: number
}> {
  const start = String(window.start).slice(0, 10)
  const finish = window.finish ? String(window.finish).slice(0, 10) : start
  return [
    { date: start, percent: 0 },
    { date: finish, percent: 100 },
  ]
}
