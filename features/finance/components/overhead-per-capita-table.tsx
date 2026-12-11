'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

type Row = {
  id: string
  wbs: string | null
  name: string
  planned: number
  actual: number
  difference: number
}

type Payload = {
  rows: Row[]
  totals: {
    planned: number
    actual: number
    difference: number
    plannedUnallocated: number
    actualUnallocated: number
  }
  plannedMonthlyTotal: number
}

const money = (value: number) =>
  new Intl.NumberFormat('fa-IR').format(Math.round(value))

export function OverheadPerCapitaTable({ fa, projectId, refreshToken = 0 }: { fa: boolean; projectId: string; refreshToken?: number }) {
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (refreshToken > 0) setReloadToken((token) => token + 1)
  }, [refreshToken])

  useEffect(() => {
    if (!projectId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const res = await fetch(`/api/finance/overhead-allocation?projectId=${projectId}`, {
          cache: 'no-store',
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || 'بارگذاری ناموفق بود')
        if (!cancelled) setData(json)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'خطا')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [projectId, reloadToken])

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {fa ? 'بارگذاری…' : 'Loading…'}
      </div>
    )
  }
  if (error) return <p className="p-4 text-sm text-red-700">{error}</p>
  if (!data) return null

  return (
    <div className="overflow-auto" dir="rtl">
      <table className="w-full border-collapse text-xs">
        <thead className="bg-slate-100">
          <tr>
            <th className="border p-2 text-right">WBS</th>
            <th className="border p-2 text-right">{fa ? 'فعالیت' : 'Activity'}</th>
            <th className="border p-2 text-center">{fa ? 'برنامه‌ای' : 'Planned'}</th>
            <th className="border p-2 text-center">{fa ? 'واقعی' : 'Actual'}</th>
            <th className="border p-2 text-center">{fa ? 'اختلاف' : 'Difference'}</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.id}>
              <td className="border p-2 font-mono">{row.wbs ?? '—'}</td>
              <td className="border p-2">{row.name}</td>
              <td className="border p-2 text-center tabular-nums">{money(row.planned)}</td>
              <td className="border p-2 text-center tabular-nums">{money(row.actual)}</td>
              <td className="border p-2 text-center tabular-nums">{money(row.difference)}</td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-semibold">
            <td className="border p-2" colSpan={2}>
              {fa ? 'تخصیص‌یافته' : 'Allocated'}
            </td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.planned - data.totals.plannedUnallocated)}</td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.actual - data.totals.actualUnallocated)}</td>
            <td className="border p-2 text-center tabular-nums" />
          </tr>
          <tr className="bg-amber-50 font-semibold">
            <td className="border p-2" colSpan={2}>
              {fa ? 'تخصیص‌نیافته' : 'Unallocated'}
            </td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.plannedUnallocated)}</td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.actualUnallocated)}</td>
            <td className="border p-2 text-center tabular-nums" />
          </tr>
          <tr className="bg-slate-100 font-bold">
            <td className="border p-2" colSpan={2}>
              {fa ? 'کل بالاسری' : 'Total overhead'}
            </td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.planned)}</td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.actual)}</td>
            <td className="border p-2 text-center tabular-nums">{money(data.totals.difference)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
