'use client'

import type { DelayAnalysis } from '@/features/technical-office/lib/delay-analysis-types'

const SAMPLE: DelayAnalysis = {
  cumulativeDelayDays: 14,
  thisMonthDelayDays: 4,
  criticalDelayedCount: 3,
  forecastEnd: '1404/09/12',
  baselineEnd: '1404/08/28',
  activities: [
    { id: 'a1', name: 'نصب پایهٔ چراغ', wbs: '3.2', plannedFinish: '1404/08/10', forecastFinish: '1404/08/18', delayDays: 8, totalFloatDays: 0, critical: true },
    { id: 'a2', name: 'کابل‌کشی فاز ۲', wbs: '3.4', plannedFinish: '1404/08/20', forecastFinish: '1404/08/26', delayDays: 6, totalFloatDays: 2, critical: false },
    { id: 'a3', name: 'تست و راه‌اندازی', wbs: '3.6', plannedFinish: '1404/08/28', forecastFinish: '1404/09/05', delayDays: 8, totalFloatDays: 0, critical: true },
  ],
  periods: [
    { period: 'فروردین', planned: 10, actual: 8, forecast: 9 },
    { period: 'اردیبهشت', planned: 25, actual: 20, forecast: 22 },
    { period: 'خرداد', planned: 40, actual: 32, forecast: 35 },
    { period: 'تیر', planned: 60, actual: 48, forecast: 52 },
  ],
}

export function DelayAnalysisPanel({
  data,
  projectId,
}: {
  data?: DelayAnalysis | null
  projectId: string
}) {
  const d = data ?? SAMPLE

  return (
    <div className="space-y-6">
      {!data && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          دادهٔ نمونه نمایش داده می‌شود (projectId: {projectId})
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-lg border p-3">
          <div className="text-xs text-slate-500">تأخیر تجمعی (روز)</div>
          <div className="text-xl font-bold">{d.cumulativeDelayDays}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-slate-500">تأخیر این ماه (روز)</div>
          <div className="text-xl font-bold">{d.thisMonthDelayDays}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-slate-500">فعالیت‌های بحرانی تاخیردار</div>
          <div className="text-xl font-bold">{d.criticalDelayedCount}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-slate-500">پایان پیش‌بینی / پایه</div>
          <div className="text-sm font-semibold">
            {d.forecastEnd} / {d.baselineEnd}
          </div>
        </div>
      </div>

      <div className="rounded-lg border">
        <div className="border-b px-3 py-2 text-sm font-semibold">فعالیت‌ها</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-500">
              <th className="px-3 py-2 text-right">نام</th>
              <th className="px-3 py-2 text-right">پایان برنامه</th>
              <th className="px-3 py-2 text-right">پایان پیش‌بینی</th>
              <th className="px-3 py-2 text-right">تأخیر (روز)</th>
            </tr>
          </thead>
          <tbody>
            {d.activities.map((a) => (
              <tr key={a.id} className="border-t">
                <td className="px-3 py-2">{a.name}</td>
                <td className="px-3 py-2">{a.plannedFinish}</td>
                <td className="px-3 py-2">{a.forecastFinish}</td>
                <td className="px-3 py-2">{a.delayDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border p-3 text-sm text-slate-500">
        نمودار دوره‌ها (قرمز/سبز/آبی) — {d.periods.length} دوره
      </div>
    </div>
  )
}
