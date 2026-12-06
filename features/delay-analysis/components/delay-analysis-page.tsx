'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useLocale } from '@/shared/components/i18n/locale-provider'
import { cn } from '@/shared/lib/utils'
import { EmptyState, PageHeader } from '@/features/admin/components/shared'
import { DELAY_ANALYSIS_COPY } from '@/features/delay-analysis/i18n'
import { DELAY_ANALYSIS_CONFIG } from '@/features/delay-analysis/config'
import { loadDelayAnalysis } from '@/features/delay-analysis/lib/load-delay-analysis'
import type { DelayActivity, DelayAnalysis } from '@/features/delay-analysis/types'
import { jalaaliToGregorianDays } from '@/features/delay-analysis/lib/date-utils'

type SortKey = 'name' | 'contractor' | 'delayDays' | 'onCriticalPath' | 'impactDays' | 'rootCause' | 'recoveryStatus'

function statusColor(value: number, thresholds: { green: number; yellow: number }) {
  if (value <= thresholds.green) return 'text-emerald-600'
  if (value <= thresholds.yellow) return 'text-amber-600'
  return 'text-rose-600'
}

function rootCauseLabel(t: (typeof DELAY_ANALYSIS_COPY)['fa'], key: DelayActivity['rootCause']) {
  switch (key) {
    case 'materials':
      return t.rootCauseMaterials
    case 'equipment':
      return t.rootCauseEquipment
    case 'crew':
      return t.rootCauseCrew
    case 'weather':
      return t.rootCauseWeather
    default:
      return t.rootCauseOther
  }
}

export function DelayAnalysisPage({ projectId }: { projectId: string | null }) {
  const { locale } = useLocale()
  const t = DELAY_ANALYSIS_COPY[locale === 'en' ? 'en' : 'fa']
  const [data, setData] = useState<DelayAnalysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<SortKey>('impactDays')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  useEffect(() => {
    if (!projectId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    loadDelayAnalysis(projectId)
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'error'))
      .finally(() => setLoading(false))
  }, [projectId])

  const sortedActivities = useMemo(() => {
    if (!data) return []
    const arr = [...data.activities]
    arr.sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      let cmp = 0
      if (typeof av === 'boolean' || typeof bv === 'boolean') {
        cmp = Number(av) - Number(bv)
      } else if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv
      } else {
        cmp = String(av).localeCompare(String(bv))
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
    return arr
  }, [data, sortKey, sortDir])

  const diffDays = useMemo(() => {
    if (!data) return 0
    return jalaaliToGregorianDays(data.forecastEnd) - jalaaliToGregorianDays(data.baselineEnd)
  }, [data])

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  if (!projectId) return <EmptyState title={t.title} description={t.subtitle} />
  if (loading) return <div className="py-16 text-center text-sm text-slate-500">{t.subtitle}</div>
  if (error || !data) return <div className="py-16 text-center text-sm text-rose-600">{error ?? t.subtitle}</div>

  const cfg = DELAY_ANALYSIS_CONFIG

  return (
    <div className="space-y-6" dir={locale === 'en' ? 'ltr' : 'rtl'}>
      <PageHeader title={t.title} description={t.subtitle} />
      <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{t.sampleBadge}</div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-lg border bg-white p-3 shadow-sm">
          <div className="text-xs text-slate-500">{t.cumulativeDelay}</div>
          <div className={cn('text-xl font-bold', statusColor(data.cumulativeDelayDays, cfg.thresholds.cumulativeDelayDays))}>
            {data.cumulativeDelayDays} {t.daysUnit}
          </div>
        </div>
        <div className="rounded-lg border bg-white p-3 shadow-sm">
          <div className="text-xs text-slate-500">{t.thisMonthDelay}</div>
          <div className={cn('text-xl font-bold', statusColor(data.thisMonthDelayDays, cfg.thresholds.thisMonthDelayDays))}>
            {data.thisMonthDelayDays} {t.daysUnit}
          </div>
        </div>
        <div className="rounded-lg border bg-white p-3 shadow-sm">
          <div className="text-xs text-slate-500">{t.criticalDelayed}</div>
          <div className={cn('text-xl font-bold', statusColor(data.criticalDelayedCount, cfg.thresholds.criticalDelayedCount))}>
            {data.criticalDelayedCount}
          </div>
        </div>
        <div className="rounded-lg border bg-white p-3 shadow-sm">
          <div className="text-xs text-slate-500">{t.forecastVsBaseline}</div>
          <div className="text-sm font-semibold">
            {data.forecastEnd} / {data.baselineEnd}
          </div>
          <div className="text-xs text-slate-500">
            {t.daysDiff}: {diffDays} {t.daysUnit}
          </div>
        </div>
      </div>

      <div className="rounded-lg border bg-white p-4 shadow-sm">
        <div className="mb-2 text-sm font-semibold">{t.chartTitle}</div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data.periods}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="period" />
            <YAxis />
            <Tooltip formatter={(v: number) => `${v} ${t.tooltipDays}`} />
            <Bar dataKey="actualDelay" stackId="a" fill={cfg.colors.delay} name={t.chartDelay} />
            <Bar dataKey="actualRecovery" stackId="a" fill={cfg.colors.recovery} name={t.chartRecovery} />
            <Bar dataKey="plannedRecovery" fill="none" stroke={cfg.colors.plannedRecovery} name={t.chartPlannedRecovery} />
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-2 text-xs text-slate-500">{t.chartNote}</div>
      </div>

      <div className="rounded-lg border bg-white shadow-sm">
        <div className="border-b px-3 py-2 text-sm font-semibold">{t.tableTitle}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500">
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('name')}>{t.colName}</th>
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('contractor')}>{t.colContractor}</th>
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('delayDays')}>{t.colDelayDays}</th>
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('onCriticalPath')}>{t.colCritical}</th>
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('impactDays')}>{t.colImpact}</th>
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('rootCause')}>{t.colRootCause}</th>
                <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('recoveryStatus')}>{t.colRecovery}</th>
              </tr>
            </thead>
            <tbody>
              {sortedActivities.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="px-3 py-2">{a.name}</td>
                  <td className="px-3 py-2">{a.contractor}</td>
                  <td className="px-3 py-2">{a.delayDays}</td>
                  <td className="px-3 py-2">
                    <span className={cn('inline-block h-2 w-2 rounded-full', a.onCriticalPath ? 'bg-rose-500' : 'bg-emerald-500')} />
                    {' '}
                    {a.onCriticalPath ? t.yes : t.no}
                  </td>
                  <td className="px-3 py-2">{a.impactDays}</td>
                  <td className="px-3 py-2">{rootCauseLabel(t, a.rootCause)}</td>
                  <td className="px-3 py-2">
                    <span className={cn('rounded px-2 py-0.5 text-xs', a.recoveryStatus === 'recovered' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
                      {a.recoveryStatus === 'recovered' ? t.recovered : t.open}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 text-xs text-slate-400">{t.sortHint}</div>
      </div>

      <div className="rounded-lg border bg-white p-4 shadow-sm">
        <div className="mb-2 text-sm font-semibold">{t.trendTitle}</div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data.trend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="period" />
            <YAxis />
            <Tooltip formatter={(v: number) => `${v} ${t.tooltipDays}`} />
            <Line type="monotone" dataKey="cumulativeDelay" stroke={cfg.colors.trend} strokeWidth={2} dot />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
