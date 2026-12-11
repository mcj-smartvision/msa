'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, RefreshCw, Trash2 } from 'lucide-react'

type PlannedDay = { date: string; percent: number }
type Existing = {
  reportCount: number
  sources: string[]
  latestPercent: number | null
  latestDate: string | null
}
type PlannedRow = {
  id: string
  wbs: string | null
  name: string
  start: string
  finish: string | null
  isMilestone: boolean
  totalWorkdays: number
  plannedDays: PlannedDay[]
  status: 'ready' | 'already_confirmed' | 'conflict' | 'no_baseline'
  existing: Existing | null
  finalPercent: number
}
type Preview = {
  today: string
  rows: PlannedRow[]
  summary: { ready: number; conflicts: number; alreadyConfirmed: number; noBaseline: number; rowCount: number }
}
type Batch = {
  id: string
  mode: 'planned_confirmed' | 'manual'
  activityCount: number
  rowCount: number
  createdAt: string
  rolledBackAt: string | null
  note: string | null
}

const SOURCE_COLOR: Record<string, string> = {
  ready: 'bg-emerald-100 text-emerald-800',
  conflict: 'bg-amber-100 text-amber-800',
  already_confirmed: 'bg-sky-100 text-sky-800',
  no_baseline: 'bg-slate-100 text-slate-600',
}

export function PlannedConfirmPanel({ projectId }: { projectId: string }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [replace, setReplace] = useState<Set<string>>(new Set())

  const [manualActivity, setManualActivity] = useState('')
  const [manualStart, setManualStart] = useState('')
  const [manualFinish, setManualFinish] = useState('')
  const [manualPercent, setManualPercent] = useState(100)
  const [manualDays, setManualDays] = useState<PlannedDay[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setMessage(null)
    try {
      const [previewRes, batchesRes] = await Promise.all([
        fetch(`/api/technical-office/planned-progress?projectId=${projectId}`, { cache: 'no-store' }),
        fetch(`/api/technical-office/planned-batches?projectId=${projectId}`, { cache: 'no-store' }),
      ])
      const previewJson = await previewRes.json()
      const batchesJson = await batchesRes.json()
      if (!previewRes.ok) throw new Error(previewJson.error || 'بارگذاری پیش‌نمایش ناموفق بود')
      setPreview(previewJson)
      setBatches(batchesJson.batches ?? [])
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'خطا')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleReplace = (id: string) => {
    setReplace((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const commitPlanned = async () => {
    if (selected.size === 0) return
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/technical-office/planned-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          activityIds: [...selected],
          replaceActivityIds: [...replace],
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'ذخیره ناموفق بود')
      setMessage(`ثبت شد: ${json.activities} فعالیت، ${json.rows} رکورد`)
      setSelected(new Set())
      setReplace(new Set())
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'خطا')
    } finally {
      setBusy(false)
    }
  }

  const previewManual = async () => {
    if (!manualActivity || !manualStart || !manualFinish) return
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/technical-office/manual-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          activityId: manualActivity,
          start: manualStart,
          finish: manualFinish,
          finalPercent: manualPercent,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'ذخیره ناموفق بود')
      setMessage(`ورود دستی ثبت شد: ${json.rows} رکورد`)
      setManualActivity('')
      setManualStart('')
      setManualFinish('')
      setManualDays([])
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'خطا')
    } finally {
      setBusy(false)
    }
  }

  const rollback = async (batchId: string) => {
    if (!confirm('کل batch برگشت داده شود؟')) return
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(
        `/api/technical-office/planned-batches?projectId=${projectId}&batchId=${batchId}`,
        { method: 'DELETE' }
      )
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'برگشت ناموفق بود')
      setMessage(`برگشت داده شد: ${json.deleted} رکورد`)
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'خطا')
    } finally {
      setBusy(false)
    }
  }

  const manualPreview = useMemo(() => {
    if (!manualStart || !manualFinish || manualFinish < manualStart) return []
    const totalDays = Math.max(1, manualFinish >= manualStart ? 1 : 1)
    const rows: PlannedDay[] = []
    const start = new Date(`${manualStart}T00:00:00Z`)
    const finish = new Date(`${manualFinish}T00:00:00Z`)
    const workdays: string[] = []
    for (let d = new Date(start); d <= finish; d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10)
      const dow = d.getUTCDay()
      if (dow !== 5) workdays.push(iso)
    }
    if (workdays.length === 0) return rows
    workdays.forEach((date, index) => {
      rows.push({
        date,
        percent: Math.round(((index + 1) / workdays.length) * manualPercent * 100) / 100,
      })
    })
    return rows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualStart, manualFinish, manualPercent])

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        بارگذاری…
      </div>
    )
  }

  return (
    <div className="space-y-4 p-4" dir="rtl">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">تأیید طبق برنامه</h3>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs"
          disabled={busy}
        >
          <RefreshCw className="h-3 w-3" />
          تازه‌سازی
        </button>
      </div>

      {message ? (
        <div className="rounded border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          {message}
        </div>
      ) : null}

      {preview ? (
        <>
          <p className="text-xs text-muted-foreground">
            امروز: {preview.today} · آماده: {preview.summary.ready} · تعارض: {preview.summary.conflicts} ·
            قبلاً تأیید: {preview.summary.alreadyConfirmed} · رکورد: {preview.summary.rowCount}
          </p>

          <div className="max-h-[50vh] overflow-auto rounded border">
            <table className="w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border p-1">انتخاب</th>
                  <th className="border p-1">WBS</th>
                  <th className="border p-1">فعالیت</th>
                  <th className="border p-1">وضعیت</th>
                  <th className="border p-1">روزهای کاری</th>
                  <th className="border p-1">درصد پایانی</th>
                  <th className="border p-1">تعارض</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.id}>
                    <td className="border p-1 text-center">
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        disabled={row.status === 'already_confirmed' || row.status === 'no_baseline'}
                        onChange={() => toggleSelect(row.id)}
                      />
                    </td>
                    <td className="border p-1 font-mono">{row.wbs ?? '—'}</td>
                    <td className="border p-1">{row.name}</td>
                    <td className="border p-1">
                      <span className={`rounded px-1.5 py-0.5 ${SOURCE_COLOR[row.status]}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="border p-1 text-center">{row.totalWorkdays}</td>
                    <td className="border p-1 text-center">{row.finalPercent}%</td>
                    <td className="border p-1 text-center">
                      {row.status === 'conflict' ? (
                        <label className="inline-flex items-center gap-1 text-[10px]">
                          <input
                            type="checkbox"
                            checked={replace.has(row.id)}
                            onChange={() => toggleReplace(row.id)}
                          />
                          جایگزینی
                        </label>
                      ) : row.existing ? (
                        <span className="text-[10px] text-slate-500">نگه‌داشت</span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() => void commitPlanned()}
            disabled={busy || selected.size === 0}
            className="inline-flex items-center gap-1 rounded bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            ثبت تأیید طبق برنامه ({selected.size})
          </button>
        </>
      ) : null}

      <div className="rounded border bg-slate-50 p-3">
        <h4 className="mb-2 text-xs font-semibold">ورود دستی (شروع، پایان، درصد نهایی)</h4>
        <div className="flex flex-wrap items-end gap-2">
          <select
            value={manualActivity}
            onChange={(e) => setManualActivity(e.target.value)}
            className="h-8 min-w-48 rounded border bg-white px-2 text-xs"
          >
            <option value="">فعالیت</option>
            {(preview?.rows ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.wbs} — {row.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={manualStart}
            onChange={(e) => setManualStart(e.target.value)}
            className="h-8 rounded border px-2 text-xs"
          />
          <input
            type="date"
            value={manualFinish}
            onChange={(e) => setManualFinish(e.target.value)}
            className="h-8 rounded border px-2 text-xs"
          />
          <input
            type="number"
            min={0}
            max={100}
            value={manualPercent}
            onChange={(e) => setManualPercent(Number(e.target.value))}
            className="h-8 w-20 rounded border px-2 text-xs"
          />
          <button
            type="button"
            onClick={() => void previewManual()}
            disabled={busy || !manualActivity || !manualStart || !manualFinish}
            className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            ثبت ورود دستی
          </button>
        </div>
        {manualPreview.length > 0 ? (
          <p className="mt-2 text-[10px] text-muted-foreground">
            پیش‌نمایش: {manualPreview.length} روز کاری، آخرین درصد {manualPreview.at(-1)?.percent}%
          </p>
        ) : null}
      </div>

      <div>
        <h4 className="mb-2 text-xs font-semibold">Batchهای ثبت‌شده</h4>
        <div className="space-y-1">
          {batches.map((batch) => (
            <div
              key={batch.id}
              className="flex items-center justify-between rounded border bg-white px-2 py-1 text-xs"
            >
              <span>
                {batch.mode} · {batch.activityCount} فعالیت · {batch.rowCount} رکورد ·{' '}
                {new Date(batch.createdAt).toLocaleString('fa-IR')}
                {batch.rolledBackAt ? ' (برگشت‌داده)' : ''}
              </span>
              {!batch.rolledBackAt ? (
                <button
                  type="button"
                  onClick={() => void rollback(batch.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded border border-red-300 px-2 py-0.5 text-[10px] text-red-700"
                >
                  <Trash2 className="h-3 w-3" />
                  برگشت
                </button>
              ) : null}
            </div>
          ))}
          {batches.length === 0 ? (
            <p className="text-xs text-muted-foreground">Batchی ثبت نشده است.</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
