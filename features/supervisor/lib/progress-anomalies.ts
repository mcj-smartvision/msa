/**
 * @file features/supervisor/lib/progress-anomalies.ts
 * @purpose منطق دامنه — سرپرست کارگاه و گزارش روزانه (progress-anomalies)
 * @safe-to-edit YES
 * @affects رنگ‌ها و پرچم‌های تاریخچهٔ پیشرفت
 * @depends-on features/supervisor/lib/weekly-activity-progress
 */

import type { Holiday } from '@/features/holidays/lib/types'
import type { DailyProgressEntry } from '@/features/supervisor/lib/daily-report-activities'

export type ProgressAnomaly =
  | 'decrease'
  | 'holiday'
  | 'weekend'
  | 'milestone'
  | 'before_prerequisite'

export const ANOMALY_LABELS: Record<ProgressAnomaly, string> = {
  decrease: 'کاهش درصد',
  holiday: 'ثبت در تعطیلی',
  weekend: 'ثبت در جمعه',
  milestone: 'مایلستون ۱۰۰ با پیش‌نیاز ناتمام',
  before_prerequisite: 'شروع قبل از پیش‌نیاز',
}

/**
 * Finds suspicious cells in the progress history. Holidays are passed in so the calendar is respected.
 */
export function anomaliesForEntry(input: {
  entries: DailyProgressEntry[]
  activityId: string
  date: string
  percent: number
  previousPercent: number | null
  isMilestone?: boolean
  prerequisitePercent?: number | null
  holidays: Holiday[]
}): ProgressAnomaly[] {
  const result: ProgressAnomaly[] = []
  if (input.previousPercent != null && input.percent < input.previousPercent) result.push('decrease')
  const holidayTitles = input.holidays.filter((holiday) => {
    if (!holiday.isActive) return false
    if (holiday.type === 'weekly') {
      const d = new Date(`${input.date}T00:00:00Z`).getUTCDay()
      return holiday.startDate <= input.date && (holiday.endDate == null || input.date <= holiday.endDate) && d === 5
    }
    return holiday.startDate <= input.date && (holiday.endDate == null || input.date <= holiday.endDate)
  })
  if (holidayTitles.length > 0) result.push('holiday')
  if (new Date(`${input.date}T00:00:00Z`).getUTCDay() === 5 && !holidayTitles.length) result.push('weekend')
  if (input.isMilestone && input.percent >= 100 && (input.prerequisitePercent ?? 100) < 100) result.push('milestone')
  return result
}

export function anomalyColor(anomalies: ProgressAnomaly[]): string | null {
  if (anomalies.includes('decrease')) return 'bg-red-100'
  if (anomalies.includes('holiday') || anomalies.includes('weekend')) return 'bg-orange-100'
  if (anomalies.includes('milestone')) return 'bg-purple-100'
  return null
}

