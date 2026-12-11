/**
 * @file features/finance/components/live-workshop-costs.tsx
 * @purpose کامپوننت UI — حسابداری، هزینه،overhead و صورت‌وضعیت (live-workshop-costs)
 * @safe-to-edit CAREFUL
 * @affects حسابداری، هزینه،overhead و صورت‌وضعیت
 * @depends-on features/finance/components/overhead-costs-matrix, features/finance/lib/overhead-schedule-months, features/finance/lib/live-workshop-cost, features/finance/lib/workshop-cost-curve, features/finance/components/workshop-cost-chart, features/evm/lib/metrics, shared/lib/utils, features/calc-trace/components/calc-trace, features/calc-trace/lib/types
 */

'use client'

import { useEffect, useReducer, useState } from 'react'
import { Loader2, Sparkles, Timer } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { LIVE_WORKSHOP_COPY } from '@/features/finance/config'
import { WorkshopCostChart } from '@/features/finance/components/workshop-cost-chart'
import type { EvmBudgetBasis } from '@/features/evm/lib/metrics'
import type { ItemCostModel } from '@/features/finance/lib/workshop-cost-curve'
import { CalcTraceProvider, CalcTraceTrigger } from '@/features/calc-trace/components/calc-trace'
import type { CalcTraceMap } from '@/features/calc-trace/lib/types'

type Payload = {
  asOfIso: string
  overheadExact: number
  overheadEstimated: number
  overhead: number
  contractor: number
  employerPurchases: number
  total: number
  breakdown?: Array<{ id: string; kind: string; title: string; source: string; note: string; amount: number }>
  activityCount: number
  monthLabels?: string[]
  monthAmounts?: number[]
  curve?: Parameters<typeof WorkshopCostChart>[0]['points']
  items?: ItemCostModel
  budgetBasis?: EvmBudgetBasis
  traces?: CalcTraceMap
}

function groupComma(value: number): string {
  return Math.round(value).toLocaleString('en-US', { maximumFractionDigits: 0 })
}

function toman(value: number, fa: boolean): string {
  return fa ? LIVE_WORKSHOP_COPY.toman(groupComma(value)) : `${groupComma(value)} Toman`
}

export function LiveWorkshopCosts({
  projectId,
  fa,
  refreshToken = 0,
}: {
  projectId: string | null
  fa: boolean
  refreshToken?: number
}) {
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, bumpReload] = useReducer((value: number) => value + 1, 0)

  useEffect(() => {
    if (refreshToken > 0) bumpReload()
  }, [refreshToken])

  useEffect(() => {
    const handler = () => bumpReload()
    window.addEventListener('sitepilot-overhead-matrix-updated', handler)
    window.addEventListener('sitepilot-employer-purchases-updated', handler)
    return () => {
      window.removeEventListener('sitepilot-overhead-matrix-updated', handler)
      window.removeEventListener('sitepilot-employer-purchases-updated', handler)
    }
  }, [])

  useEffect(() => {
    if (!projectId) {
      setData(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const url = `/api/finance/live-costs?projectId=${encodeURIComponent(projectId)}&t=${Date.now()}`
        const response = await fetch(url, { cache: 'no-store' })
        const json = await response.json()
        if (!response.ok) throw new Error(json.error || (fa ? LIVE_WORKSHOP_COPY.loadFailed : 'Load failed'))
        if (!cancelled) setData(json as Payload)
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'error')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [projectId, fa, reloadToken])

  if (!projectId) {
    return (
      <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
        {fa ? LIVE_WORKSHOP_COPY.selectProject : 'Select a project first.'}
      </p>
    )
  }

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center rounded-2xl border bg-white p-10 text-slate-500">
        <Loader2 className="me-2 h-4 w-4 animate-spin" />
        {fa ? LIVE_WORKSHOP_COPY.calculating : 'Calculating live cost…'}
      </div>
    )
  }

  if (error) {
    return <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
  }

  if (!data) return null

  const shareOf = (amount: number) =>
    `${data.total > 0 ? Math.round((amount / data.total) * 100) : 0}${fa ? LIVE_WORKSHOP_COPY.percent : '%'}`

  return (
    <CalcTraceProvider traces={data.traces}>
    <div className="space-y-5">
      <section className="group overflow-hidden rounded-[28px] border border-slate-200 bg-gradient-to-br from-slate-950 via-slate-900 to-orange-950 p-6 text-white shadow-lg">
        <div className="flex items-center gap-2 text-orange-200">
          <Sparkles className="h-4 w-4" />
          <p className="text-[12px] font-medium">
            {fa ? LIVE_WORKSHOP_COPY.totalToDate : 'Workshop cost incurred to date'}
          </p>
          <CalcTraceTrigger
            metrics={['accountant.overhead_cumulative', 'accountant.cost_variance', 'accountant.contractor_share']}
            className="ms-auto text-orange-200 hover:bg-white/10 hover:text-white"
          />
        </div>
        <p className="mt-3 text-4xl font-bold tabular-nums tracking-tight">{toman(data.total, fa)}</p>
        {(() => {
          const curve = data.curve ?? []
          const bac = Math.max(0, ...curve.map((p) => p.planned ?? 0))
          const today = curve.find((p) => p.isToday) ?? null
          const pv = today?.planned ?? null
          const ev = today?.earned ?? null
          const ac = data.total
          const cv = ev != null ? ev - ac : null
          if (curve.length === 0) return null
          return (
            <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[12px] leading-6 text-white tabular-nums ring-1 ring-white/15" dir="ltr">
              {bac > 0 ? (
                <>
                  BAC = {toman(bac, fa)} · PV = BAC × Planned% = {pv != null ? toman(pv, fa) : '—'} · EV = BAC × Actual% = {ev != null ? toman(ev, fa) : '—'} · CV = EV − AC = {cv != null ? toman(cv, fa) : '—'}
                </>
              ) : (
                <>BAC ثبت نشده — برای نمایش فرمول‌ها، BAC را در صفحهٔ برآورد وارد کنید. AC = {toman(ac, fa)}</>
              )}
            </p>
          )
        })()}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="group rounded-2xl bg-white/10 p-3">
            <div className="flex items-start justify-between gap-1">
              <p className="text-[11px] text-slate-300">{fa ? LIVE_WORKSHOP_COPY.closedOverhead : 'Closed overhead'}</p>
              <CalcTraceTrigger metrics={['accountant.overhead_cumulative']} className="text-slate-300 hover:bg-white/10 hover:text-white" />
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums">{toman(data.overheadExact, fa)}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-amber-200">
              <Timer className="h-3.5 w-3.5" />
              {fa ? LIVE_WORKSHOP_COPY.currentMonthEstimate : 'Current month estimate'}
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums">{toman(data.overheadEstimated, fa)}</p>
          </div>
          <div className="group rounded-2xl bg-white/10 p-3">
            <div className="flex items-start justify-between gap-1">
              <p className="text-[11px] text-teal-200">{fa ? LIVE_WORKSHOP_COPY.contractorShare : 'Contractor share'}</p>
              <CalcTraceTrigger metrics={['accountant.contractor_share']} className="text-teal-200 hover:bg-white/10 hover:text-white" />
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums">{toman(data.contractor, fa)}</p>
            <p className="mt-1 text-[11px] text-slate-300">{shareOf(data.contractor)}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="text-[11px] text-indigo-200">{fa ? LIVE_WORKSHOP_COPY.employerPurchases : 'Employer purchases'}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{toman(data.employerPurchases ?? 0, fa)}</p>
            <p className="mt-1 text-[11px] text-slate-300">{shareOf(data.employerPurchases ?? 0)}</p>
          </div>
        </div>
      </section>

      {data.curve ? (
        <section className="group overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b bg-slate-50 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              {fa ? LIVE_WORKSHOP_COPY.chartTitle : 'Workshop cost over time'}
            </h3>
            <CalcTraceTrigger metrics={['accountant.cost_variance']} />
          </div>
          <WorkshopCostChart points={data.curve} budgetBasis={data.budgetBasis} />
        </section>
      ) : null}

      <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
        <div className="border-b bg-slate-50 px-5 py-4">
          <h3 className="text-base font-semibold text-slate-900">
            {fa ? LIVE_WORKSHOP_COPY.summaryTitle : 'Workshop cost summary'}
          </h3>
          <p className="mt-1 text-[12px] text-slate-500">
            {fa
              ? LIVE_WORKSHOP_COPY.summaryHint
              : 'Each row shows where that amount comes from.'}
          </p>
        </div>
        <div className="overflow-auto">
          <table className="min-w-full text-[13px]">
            <thead>
              <tr className="bg-slate-100 text-slate-600">
                <th className="px-4 py-2.5 text-start font-semibold">{fa ? LIVE_WORKSHOP_COPY.colItem : 'Item'}</th>
                <th className="px-4 py-2.5 text-start font-semibold">{fa ? LIVE_WORKSHOP_COPY.colSource : 'Source'}</th>
                <th className="px-4 py-2.5 text-start font-semibold">{fa ? LIVE_WORKSHOP_COPY.colHow : 'How'}</th>
                <th className="px-4 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.colAmount : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              {(data.breakdown ?? []).map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    'border-t border-slate-100',
                    row.kind === 'overhead-estimate' && 'bg-amber-50/70',
                    row.kind === 'contractor' && 'bg-teal-50/50',
                    row.kind === 'employer-purchase' && 'bg-indigo-50/50'
                  )}
                >
                  <td className="px-4 py-3 font-medium text-slate-900">{row.title}</td>
                  <td className="px-4 py-3 text-slate-600">{row.source}</td>
                  <td className="px-4 py-3 text-[12px] text-slate-500">{row.note}</td>
                  <td className="px-4 py-3 text-end font-semibold tabular-nums text-slate-900">
                    {toman(row.amount, fa)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-800 bg-slate-900 text-white">
                <td className="px-4 py-3 font-semibold" colSpan={3}>
                  {fa ? LIVE_WORKSHOP_COPY.totalIncurred : 'Total incurred to date'}
                </td>
                <td className="px-4 py-3 text-end text-lg font-bold tabular-nums">
                  {toman(data.total, fa)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {data.items ? <ItemCostTable items={data.items} fa={fa} /> : null}
    </div>
    </CalcTraceProvider>
  )
}

function ItemCostTable({ items, fa }: { items: ItemCostModel; fa: boolean }) {
  const sum = (pick: (row: ItemCostModel['rows'][number]) => number) =>
    items.rows.reduce((total, row) => total + pick(row), 0)
  const itemsTotal = sum((row) => row.total)
  const extras = [
    {
      id: 'unallocated',
      title: fa ? LIVE_WORKSHOP_COPY.unallocatedOverhead : 'Overhead of months without progress',
      amount: items.unallocatedOverhead,
    },
    {
      id: 'on-site',
      title: fa ? LIVE_WORKSHOP_COPY.materialsOnSite : 'Materials on site (bought, not yet built in)',
      amount: items.materialsOnSite,
    },
  ].filter((row) => Math.round(row.amount) !== 0)

  return (
    <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
      <div className="border-b bg-slate-50 px-5 py-4">
        <h3 className="text-base font-semibold text-slate-900">
          {fa ? LIVE_WORKSHOP_COPY.itemCostTitle : 'Cost of each schedule item to date'}
        </h3>
        <p className="mt-1 text-[12px] leading-6 text-slate-500">
          {fa
            ? LIVE_WORKSHOP_COPY.itemCostHint
            : 'Contractor = contract value × progress · overhead = monthly overhead × earned-weight share · purchases built in = amount × share × progress.'}
        </p>
      </div>
      <div className="overflow-auto">
        <table className="min-w-full text-[13px]">
          <thead>
            <tr className="bg-slate-100 text-slate-600">
              <th className="px-3 py-2.5 text-start font-semibold">{fa ? LIVE_WORKSHOP_COPY.scheduleItem : 'Item'}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.progress : 'Progress'}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.contractor : 'Contractor'}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.overheadShare : 'Overhead'}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.purchasesAll : 'Purchases (all)'}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.purchasesBuiltIn : 'Purchases built in'}</th>
              <th className="px-3 py-2.5 text-end font-semibold">{fa ? LIVE_WORKSHOP_COPY.itemCost : 'Item cost'}</th>
            </tr>
          </thead>
          <tbody>
            {items.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  {fa ? LIVE_WORKSHOP_COPY.noItemCost : 'No item cost yet.'}
                </td>
              </tr>
            ) : (
              items.rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="px-3 py-2.5 text-slate-900">
                    {row.wbs ? <span className="me-1 tabular-nums text-slate-500">{row.wbs}</span> : null}
                    {row.name}
                  </td>
                  <td className="px-3 py-2.5 text-end tabular-nums text-slate-600">
                    {Math.round(row.percent * 10) / 10}
                    {fa ? LIVE_WORKSHOP_COPY.percent : '%'}
                  </td>
                  <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(row.contractor)}</td>
                  <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(row.overhead)}</td>
                  <td className="px-3 py-2.5 text-end tabular-nums text-slate-500">{groupComma(row.purchaseAllocated)}</td>
                  <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(row.purchaseConsumed)}</td>
                  <td className="px-3 py-2.5 text-end font-semibold tabular-nums text-slate-900">{groupComma(row.total)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
              <td className="px-3 py-2.5" colSpan={2}>
                {fa ? LIVE_WORKSHOP_COPY.itemsTotal : 'Items total'}
              </td>
              <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(sum((r) => r.contractor))}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(sum((r) => r.overhead))}</td>
              <td className="px-3 py-2.5 text-end tabular-nums text-slate-500">{groupComma(sum((r) => r.purchaseAllocated))}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(sum((r) => r.purchaseConsumed))}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{groupComma(itemsTotal)}</td>
            </tr>
            {extras.map((row) => (
              <tr key={row.id} className="border-t border-slate-100 text-slate-600">
                <td className="px-3 py-2" colSpan={6}>
                  + {row.title}
                </td>
                <td className="px-3 py-2 text-end tabular-nums">{groupComma(row.amount)}</td>
              </tr>
            ))}
            <tr className="border-t border-slate-800 bg-slate-900 text-white">
              <td className="px-3 py-3 font-semibold" colSpan={6}>
                {fa ? LIVE_WORKSHOP_COPY.equalsTotal : 'Equals total incurred to date'}
              </td>
              <td className="px-3 py-3 text-end font-bold tabular-nums">
                {groupComma(itemsTotal + extras.reduce((s, row) => s + row.amount, 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}
