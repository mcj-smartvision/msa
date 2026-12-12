'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Info, Loader2, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { createClient as createBrowserSupabaseClient } from '@/shared/lib/supabase/client'
import { OVERHEAD_PER_CAPITA_COPY as C } from '@/features/finance/config'
import { cn } from '@/shared/lib/utils'

type MonthTrace = {
  percentStart: number
  percentEnd: number
  weight: number
  delta: number
  weighted: number
  denominator: number
  share: number
  allocated: number
  basis: string
}

type Row = {
  id: string
  wbs: string | null
  name: string
  planned: number
  actual: number
  difference: number
  months?: Array<{
    monthStartIso: string
    label: string
    amount: number
    planned: MonthTrace
    actual: MonthTrace
  }>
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

/** Fixed decimals, e.g. weight 0.036 → ۰٫۰۳۶ (never collapses a small weight to zero). */
const dec = (value: number, min: number, max: number) =>
  new Intl.NumberFormat('fa-IR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(value)

/** Up to `digits` decimals; a whole number stays whole (100 → ۱۰۰). */
const num = (value: number, digits: number) =>
  new Intl.NumberFormat('fa-IR', { maximumFractionDigits: digits }).format(value)

/** Share in percent: at least 2 decimals, so 0.30% does not print as 0%. */
const sharePct = (value: number) =>
  new Intl.NumberFormat('fa-IR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value)

export function OverheadPerCapitaTable({ fa, projectId, refreshToken = 0 }: { fa: boolean; projectId: string; refreshToken?: number }) {
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [selected, setSelected] = useState<{
    row: Row
    month: NonNullable<Row['months']>[number]
    trace: MonthTrace
    kind: 'planned' | 'actual' | 'difference'
  } | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set())
  const [rebuilding, setRebuilding] = useState(false)
  const [rebuildMsg, setRebuildMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const hasDataRef = useRef(false)
  const prevRefreshTokenRef = useRef(refreshToken)

  // A parent refreshToken bump that lands before the first load finishes must
  // not start a second parallel fetch; the in-flight one already reads fresh.
  useEffect(() => {
    if (refreshToken > prevRefreshTokenRef.current) {
      if (!hasDataRef.current) return
      setReloadToken((token) => token + 1)
    }
    prevRefreshTokenRef.current = refreshToken
  }, [refreshToken])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const res = await fetch(`/api/finance/overhead-allocation?projectId=${projectId}&t=${Date.now()}`, {
          cache: 'no-store',
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || 'بارگذاری ناموفق بود')
        if (!cancelled) {
          hasDataRef.current = true
          setData(json)
        }
      } catch (err) {
        // A transient failure during a background reload must not blank a
        // table the user is already reading; keep the last good data.
        if (!cancelled && !hasDataRef.current) {
          setError(err instanceof Error ? err.message : 'خطا')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [projectId, reloadToken])

  // Live updates: a fresh stored allocation for this project reloads the table
  // and flashes the changed cells. A batch insert fires one event per row, so
  // the reload is coalesced into a short window instead of refetching per row.
  // Realtime needs the table in the supabase_realtime publication (migrations
  // 124/125); if the channel never joins, the table still refreshes on focus
  // and tab change via refreshToken.
  const reloadTimer = useRef<number | null>(null)
  const flashTimers = useRef<Map<string, number>>(new Map())
  const scheduleReload = useCallback((activityId: string | null) => {
    if (activityId) {
      setFlashIds((prev) => new Set(prev).add(activityId))
      const previous = flashTimers.current.get(activityId)
      if (previous != null) window.clearTimeout(previous)
      flashTimers.current.set(
        activityId,
        window.setTimeout(() => {
          setFlashIds((prev) => {
            const next = new Set(prev)
            next.delete(activityId)
            return next
          })
          flashTimers.current.delete(activityId)
        }, 2400)
      )
    }
    if (reloadTimer.current != null) return
    reloadTimer.current = window.setTimeout(() => {
      reloadTimer.current = null
      setReloadToken((token) => token + 1)
    }, 350)
  }, [])

  useEffect(() => {
    if (!projectId) return
    const supabase = createBrowserSupabaseClient()
    const channel = supabase
      .channel(`overhead-allocations:${projectId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'overhead_allocations', filter: `project_id=eq.${projectId}` },
        (payload) => {
          const activityId = (payload.new as { activity_id?: string | null })?.activity_id ?? null
          scheduleReload(activityId)
        }
      )
      .subscribe()
    return () => {
      if (reloadTimer.current != null) window.clearTimeout(reloadTimer.current)
      reloadTimer.current = null
      for (const timer of flashTimers.current.values()) window.clearTimeout(timer)
      flashTimers.current.clear()
      void supabase.removeChannel(channel)
    }
  }, [projectId, scheduleReload])

  // One click: rebuild the Actual basis for every month from the supervisor
  // daily reports and store it as a fresh batch. The service never touches the
  // Planned kind in this mode.
  const rebuildActual = useCallback(async () => {
    setRebuilding(true)
    setRebuildMsg(null)
    try {
      const res = await fetch(`/api/finance/overhead-allocate?projectId=${encodeURIComponent(projectId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rebuildActual: true, note: C.rebuildNote }),
        cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || C.rebuildFailed)
      const rows = Number(json.rowsInserted ?? 0)
      setRebuildMsg({
        ok: true,
        text: fa
          ? C.rebuildDone(rows)
          : `Corrected batch created: ${rows} rows. Planned values were not changed.`,
      })
      setReloadToken((token) => token + 1)
    } catch (err) {
      setRebuildMsg({
        ok: false,
        text: `${fa ? C.rebuildFailed : 'Rebuild failed'}: ${err instanceof Error ? err.message : C.error}`,
      })
    } finally {
      setRebuilding(false)
    }
  }, [projectId, fa])

  const fallbackActualIds = useMemo(() => {
    const ids = new Set<string>()
    for (const row of data?.rows ?? []) {
      for (const month of row.months ?? []) {
        if (month.actual.basis === 'fallback_planned_no_actual') ids.add(row.id)
      }
    }
    return ids
  }, [data])

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {fa ? 'بارگذاری…' : 'Loading…'}
      </div>
    )
  }
  if (error) return <p className="p-4 text-sm text-red-700">{error}</p>
  if (!data) return null

  const openTrace = (row: Row, kind: 'planned' | 'actual' | 'difference') => {
    const months = row.months ?? []
    if (months.length === 0) return
    // The panel explains one month; default to the latest month with a trace.
    const month = [...months].reverse().find((m) => m.amount > 0) ?? months[months.length - 1]!
    setSelected({ row, month, trace: kind === 'planned' ? month.planned : month.actual, kind })
  }

  const moneyButton = (row: Row, kind: 'planned' | 'actual' | 'difference', value: number, className?: string) => (
    <button
      type="button"
      onClick={() => openTrace(row, kind)}
      className={cn(
        'w-full rounded px-1 py-0.5 tabular-nums outline-none transition hover:bg-sky-50 focus:bg-sky-50 focus:ring-1 focus:ring-sky-300',
        flashIds.has(row.id) && 'animate-pulse bg-emerald-100',
        className
      )}
      title={fa ? C.clickHint : 'Click to see the formula'}
    >
      {money(value)}
    </button>
  )

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">{fa ? C.clickHint : 'Click any amount to see its formula.'}</p>
        <button
          type="button"
          onClick={() => setHelpOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
          aria-expanded={helpOpen}
        >
          <Info className="h-3.5 w-3.5" />
          {helpOpen ? C.hideHelp : C.showHelp}
        </button>
      </div>

      {helpOpen ? (
        <section className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs leading-6 text-slate-700">
          <h3 className="mb-1 text-sm font-semibold text-slate-900">{C.helpTitle}</h3>
          <p className="font-medium text-slate-900">نحوه‌ی تخصیص هزینه‌ی سرانه‌ی بالاسری:</p>
          <ul className="mt-1 list-none space-y-1">
            {C.helpLines.map((line, index) => (
              <li key={index}>✓ {line}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2">
        <p className="text-[11px] leading-5 text-slate-500">
          {fa ? C.rebuildActualHint : 'Rebuilds Actual from supervisor daily reports and stores a corrected batch. Planned stays as is.'}
        </p>
        <button
          type="button"
          onClick={rebuildActual}
          disabled={rebuilding}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
          title={fa ? C.rebuildActualHint : 'Rebuild Actual'}
        >
          {rebuilding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {rebuilding ? (fa ? C.rebuilding : 'Rebuilding…') : fa ? C.rebuildActual : 'Rebuild Actual'}
        </button>
      </div>

      {rebuildMsg ? (
        <p
          className={cn(
            'rounded-md p-2 text-[11px] leading-5',
            rebuildMsg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
          )}
        >
          {rebuildMsg.text}
        </p>
      ) : null}

      <div className="overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="border p-2 text-right">WBS</th>
              <th className="border p-2 text-right">{fa ? C.activityCol : 'Activity'}</th>
              <th className="border p-2 text-center">{fa ? C.plannedCol : 'Planned'}</th>
              <th className="border p-2 text-center">{fa ? C.actualCol : 'Actual'}</th>
              <th className="border p-2 text-center">{fa ? C.differenceCol : 'Difference'}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const isFallback = fallbackActualIds.has(row.id)
              return (
                <tr key={row.id} className={cn(isFallback && 'bg-amber-50')}>
                  <td className="border p-2 font-mono">{row.wbs ?? '—'}</td>
                  <td className="border p-2">
                    {row.name}
                    {isFallback ? (
                      <span className="ms-1 inline-flex align-middle text-amber-600" title={C.fallbackWarning}>
                        <TriangleAlert className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </td>
                  <td className="border p-1 text-center">{moneyButton(row, 'planned', row.planned)}</td>
                  <td className={cn('border p-1 text-center', isFallback && 'bg-amber-50')}>{moneyButton(row, 'actual', row.actual)}</td>
                  <td
                    className={cn(
                      'border p-1 text-center',
                      row.difference > 0 && 'bg-emerald-50 text-emerald-800',
                      row.difference < 0 && 'bg-rose-50 text-rose-800'
                    )}
                  >
                    {moneyButton(row, 'difference', row.difference)}
                  </td>
                </tr>
              )
            })}
            <tr className="bg-slate-50 font-semibold">
              <td className="border p-2" colSpan={2}>
                {fa ? C.allocated : 'Allocated'}
              </td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.planned - data.totals.plannedUnallocated)}</td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.actual - data.totals.actualUnallocated)}</td>
              <td className="border p-2 text-center tabular-nums" />
            </tr>
            <tr className="bg-amber-50 font-semibold">
              <td className="border p-2" colSpan={2}>
                {fa ? C.unallocated : 'Unallocated'}
                <span className="ms-1 inline-flex align-middle text-amber-600">
                  <TriangleAlert className="h-3.5 w-3.5" />
                </span>
              </td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.plannedUnallocated)}</td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.actualUnallocated)}</td>
              <td className="border p-2 text-center tabular-nums" />
            </tr>
            <tr className="bg-slate-100 font-bold">
              <td className="border p-2" colSpan={2}>
                {fa ? C.totalOverhead : 'Total overhead'}
              </td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.planned)}</td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.actual)}</td>
              <td className="border p-2 text-center tabular-nums">{money(data.totals.difference)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {selected ? (
        <TracePanel
          fa={fa}
          row={selected.row}
          month={selected.month}
          trace={selected.trace}
          kind={selected.kind}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  )
}

function TracePanel({
  fa,
  row,
  month,
  trace,
  kind,
  onClose,
}: {
  fa: boolean
  row: Row
  month: NonNullable<Row['months']>[number]
  trace: MonthTrace
  kind: 'planned' | 'actual' | 'difference'
  onClose: () => void
}) {
  const basisLabel =
    trace.basis === 'fallback_planned_no_actual'
      ? C.basisFallback
      : trace.basis === 'actual' || kind === 'actual'
        ? C.basisActual
        : C.basisPlanned
  const months = row.months ?? []
  const [monthKey, setMonthKey] = useState(month.monthStartIso)
  const current = months.find((m) => m.monthStartIso === monthKey) ?? month
  const currentTrace = kind === 'planned' ? current.planned : current.actual

  // Raw stored values, formatted only for display: the shown formula is the
  // same multiplication the allocation used, with no intermediate rounding.
  const weightText = dec(currentTrace.weight, 3, 4)
  const startText = num(currentTrace.percentStart, 3)
  const endText = num(currentTrace.percentEnd, 3)
  const weightedText = `${weightText} × (${endText} − ${startText}) ÷ 100 = ${dec(currentTrace.weighted, 3, 4)}`
  const denominatorText = dec(currentTrace.denominator, 2, 4)
  const shareValue =
    currentTrace.denominator > 0
      ? (Math.max(0, currentTrace.weighted) / currentTrace.denominator) * 100
      : 0
  const tinyWeight = currentTrace.weight < 0.01

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-end bg-slate-900/30 p-3 sm:items-center" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl border border-slate-200 bg-white p-4 shadow-xl" dir="rtl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {row.name}
              {row.wbs ? <span className="ms-2 font-mono text-xs font-normal text-slate-500">WBS {row.wbs}</span> : null}
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {fa ? 'ماه' : 'Month'}: {current.label} · {basisLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
            aria-label={C.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mt-3 block text-[11px] font-medium text-slate-600">
          {fa ? 'این مبلغ از جمع ماه‌های زیر ساخته شده است؛ ماه را انتخاب کنید:' : 'Pick a month:'}
          <select
            value={current.monthStartIso}
            onChange={(event) => setMonthKey(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
          >
            {months.map((m) => (
              <option key={m.monthStartIso} value={m.monthStartIso}>
                {m.label} — {money(kind === 'planned' ? m.planned.allocated : m.actual.allocated)}
              </option>
            ))}
          </select>
        </label>

        {currentTrace.basis === 'fallback_planned_no_actual' ? (
          <p className="mt-3 flex items-start gap-1 rounded-md bg-amber-50 p-2 text-xs leading-5 text-amber-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {C.fallbackWarning}
          </p>
        ) : null}
        {currentTrace.basis === 'unabsorbed' ? (
          <p className="mt-3 rounded-md bg-amber-50 p-2 text-xs leading-5 text-amber-800">{C.unabsorbedWarning}</p>
        ) : null}
        {currentTrace.weighted < 0 ? (
          <p className="mt-3 rounded-md bg-rose-50 p-2 text-xs leading-5 text-rose-800">{C.negativeProgress}</p>
        ) : null}

        <dl className="mt-3 space-y-1.5 text-xs leading-6 text-slate-800">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.weight}</dt>
            <dd className="flex items-center gap-1 font-semibold tabular-nums">
              {weightText}
              {tinyWeight ? (
                <span
                  className="rounded bg-slate-100 px-1 text-[10px] font-normal text-slate-600"
                  title={fa ? 'این فعالیت وزن بسیار کمی دارد.' : 'This activity has a very small weight.'}
                >
                  {fa ? 'وزن ناچیز' : 'Tiny weight'}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.percentStart}</dt>
            <dd className="tabular-nums">{startText}٪</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.percentEnd}</dt>
            <dd className="tabular-nums">{endText}٪</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.weightedProgress}</dt>
            <dd className="tabular-nums" dir="ltr">{weightedText}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.denominator}</dt>
            <dd className="tabular-nums">{denominatorText}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.share}</dt>
            <dd className="tabular-nums">{sharePct(shareValue)}٪</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{C.monthOverhead}</dt>
            <dd className="tabular-nums">{money(current.amount)} تومان</dd>
          </div>
          <div className="flex justify-between gap-2 border-t border-slate-100 pt-1.5">
            <dt className="font-semibold text-slate-700">{C.allocatedAmount}</dt>
            <dd className="font-bold tabular-nums">{money(currentTrace.allocated)} تومان</dd>
          </div>
          <p className="text-[11px] text-slate-500">
            {weightedText}
            {' · '}
            {sharePct(shareValue)}٪ × {money(current.amount)} = {money(currentTrace.allocated)}
          </p>
          <p className="text-[11px] text-slate-400">سهم این ماه در جمع ردیف: {money(kind === 'planned' ? current.planned.allocated : current.actual.allocated)} تومان از {money(kind === 'planned' ? row.planned : row.actual)} تومان</p>
        </dl>
      </div>
    </div>
  )
}
