'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Check,
  Database,
  ExternalLink,
  HardDrive,
  Loader2,
  Server,
  X,
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import type { HealthCheckRow, MonitoringEvent } from '@/shared/lib/monitoring/store'
import {
  SEVERITY_FA,
  faDateTime,
  faDurationMinutes,
  faNumber,
  faRelative,
} from '@/shared/lib/monitoring/format-fa'

type Tab = 'open' | 'history' | 'health'

interface Props {
  initialEvents: MonitoringEvent[]
  initialHealth: HealthCheckRow[]
  initialLatestHealth: HealthCheckRow[]
  sources: string[]
  projects: { id: string; name: string }[]
}

function severityBadge(s: string) {
  const meta = SEVERITY_FA[s] ?? { emoji: '⚪', label: s }
  const cls =
    s === 'critical'
      ? 'bg-red-100 text-red-700 ring-red-200'
      : s === 'warning'
        ? 'bg-orange-100 text-orange-700 ring-orange-200'
        : 'bg-sky-100 text-sky-700 ring-sky-200'
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1', cls)}>
      {meta.emoji} {meta.label}
    </span>
  )
}

function Sparkline({ points }: { points: { ok: boolean; ms: number | null }[] }) {
  if (points.length < 2) return <p className="text-[11px] text-slate-400">هنوز داده کافی برای نمودار نیست</p>
  const max = Math.max(...points.map((p) => p.ms ?? 0), 1)
  const w = 560
  const h = 64
  const step = w / Math.max(1, points.length - 1)
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(h - 4 - ((p.ms ?? 0) / max) * (h - 10)).toFixed(1)}`)
    .join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={path} fill="none" stroke="#0ea5e9" strokeWidth="2" />
      {points.map((p, i) => (
        <circle key={i} cx={i * step} cy={h - 4 - ((p.ms ?? 0) / max) * (h - 10)} r="2.5" fill={p.ok ? '#10b981' : '#ef4444'} />
      ))}
    </svg>
  )
}

export function MonitoringCenter({ initialEvents, initialHealth, initialLatestHealth, sources, projects }: Props) {
  const router = useRouter()
  const [events, setEvents] = useState<MonitoringEvent[]>(initialEvents)
  const [tab, setTab] = useState<Tab>('open')
  const [selected, setSelected] = useState<MonitoringEvent | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)

  // فیلترها
  const [fSeverity, setFSeverity] = useState('')
  const [fSource, setFSource] = useState('')
  const [fProject, setFProject] = useState('')
  const [fFrom, setFFrom] = useState('')
  const [fTo, setFTo] = useState('')
  const [onlyUnack, setOnlyUnack] = useState(false)

  // Realtime: رویداد جدید = رفرش داده از سرور
  useEffect(() => {
    let t: number | null = null
    const onStorage = () => {
      if (t) window.clearTimeout(t)
      t = window.setTimeout(() => router.refresh(), 800)
    }
    window.addEventListener('monitoring:changed', onStorage)
    return () => {
      window.removeEventListener('monitoring:changed', onStorage)
      if (t) window.clearTimeout(t)
    }
  }, [router])

  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])

  const openEvents = useMemo(() => {
    const sevOrder: Record<string, number> = { critical: 0, warning: 1, info: 2 }
    return events
      .filter((e) => e.status === 'open')
      .sort(
        (a, b) =>
          (sevOrder[a.severity] ?? 9) - (sevOrder[b.severity] ?? 9) ||
          new Date(b.first_seen_at).getTime() - new Date(a.first_seen_at).getTime()
      )
  }, [events])

  const filteredHistory = useMemo(() => {
    return events.filter((e) => {
      if (fSeverity && e.severity !== fSeverity) return false
      if (fSource && e.source !== fSource) return false
      if (fProject && e.project_id !== fProject) return false
      if (onlyUnack && e.acknowledged) return false
      if (fFrom && new Date(e.first_seen_at).getTime() < new Date(fFrom).getTime()) return false
      if (fTo && new Date(e.first_seen_at).getTime() > new Date(fTo).getTime()) return false
      return true
    })
  }, [events, fSeverity, fSource, fProject, onlyUnack, fFrom, fTo])

  // نمودار ۱۴ روز — تجمیع سمت کلاینت
  const trend = useMemo(() => {
    const days: { dateKey: string; label: string; critical: number; warning: number; info: number }[] = []
    const now = new Date()
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      days.push({ dateKey: key, label: key.slice(5), critical: 0, warning: 0, info: 0 })
    }
    for (const e of events) {
      const key = e.first_seen_at.slice(0, 10)
      const day = days.find((d) => d.dateKey === key)
      if (day) day[e.severity]++
    }
    return days
  }, [events])
  const trendMax = Math.max(1, ...trend.map((d) => d.critical + d.warning + d.info))

  const healthCards = useMemo(() => {
    const compMeta = [
      { key: 'database' as const, label: 'دیتابیس', icon: Database },
      { key: 'api' as const, label: 'API', icon: Server },
      { key: 'storage' as const, label: 'ذخیره‌سازی', icon: HardDrive },
    ]
    return compMeta.map((c) => {
      const latest = initialLatestHealth.find((h) => h.component === c.key) ?? null
      const series = initialHealth.filter((h) => h.component === c.key).slice(-60)
      return { ...c, latest, series }
    })
  }, [initialHealth, initialLatestHealth])

  const openSelected = useCallback((e: MonitoringEvent) => {
    setSelected(e)
    setNoteDraft(e.note ?? '')
    setSaveMsg(null)
  }, [])

  const acknowledge = async (ev: MonitoringEvent, value: boolean) => {
    setSaving(true)
    setSaveMsg(null)
    try {
      const res = await fetch('/api/monitoring/acknowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ev.id, acknowledged: value, note: noteDraft || undefined }),
        cache: 'no-store',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'خطا در ثبت')
      const updated: MonitoringEvent = {
        ...ev,
        acknowledged: value,
        acknowledged_at: value ? new Date().toISOString() : null,
        note: noteDraft || ev.note,
      }
      setEvents((prev) => prev.map((p) => (p.id === ev.id ? updated : p)))
      setSelected(updated)
      setSaveMsg('ثبت شد ✓')
      router.refresh()
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'خطا در ثبت')
    } finally {
      setSaving(false)
    }
  }

  const renderRow = (e: MonitoringEvent) => (
    <button
      key={e.id}
      type="button"
      onClick={() => openSelected(e)}
      className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-right text-xs hover:bg-slate-50"
    >
      <span className="shrink-0 text-base">{SEVERITY_FA[e.severity]?.emoji}</span>
      <span className="min-w-0 flex-1 basis-40">
        <span className="block truncate font-medium text-slate-800" title={e.title}>{e.title}</span>
        <span className="block truncate text-[10px] text-slate-400" title={`${e.source} · ${faDateTime(e.first_seen_at)}`}>
          {e.source}
          {e.project_id ? ` · ${projectNames.get(e.project_id) ?? ''}` : ''} · {faRelative(e.first_seen_at) === 'همین الان' ? faDateTime(e.first_seen_at) : `${faDateTime(e.first_seen_at)} (${faRelative(e.first_seen_at)})`} · تکرار {faNumber(e.occurrence_count)}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {severityBadge(e.severity)}
        {e.acknowledged ? (
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">بررسی شد</span>
        ) : (
          <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">تأیید نشده</span>
        )}
        <span className="text-[10px] text-slate-400">{e.status === 'open' ? 'باز' : 'برطرف‌شده'}</span>
      </span>
    </button>
  )

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Activity className="h-5 w-5 text-sky-600" /> مرکز پایش سیستم
        </h1>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
          {faNumber(openEvents.length)} مشکل باز
        </span>
      </div>

      {/* کارت‌های سلامت */}
      <div className="grid gap-3 sm:grid-cols-3">
        {healthCards.map((c) => {
          const ok = c.latest?.ok
          return (
            <div key={c.key} className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <c.icon className="h-4 w-4 text-slate-500" /> {c.label}
                </span>
                <span
                  className={cn(
                    'h-2.5 w-2.5 rounded-full',
                    c.latest == null ? 'bg-slate-300' : ok ? 'bg-emerald-500' : 'bg-red-500'
                  )}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {c.latest
                  ? `وضعیت: ${c.latest.ok ? 'سالم' : 'خطا'} · پاسخ ${faNumber(c.latest.response_ms ?? 0)}ms · ${faRelative(c.latest.checked_at)}`
                  : 'هنوز بررسی ثبت نشده'}
              </p>
              <div className="mt-1">
                <Sparkline points={c.series.map((h) => ({ ok: h.ok, ms: h.response_ms }))} />
              </div>
            </div>
          )
        })}
      </div>

      {/* نمودار روند ۱۴ روز */}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <h2 className="text-xs font-bold text-slate-800">روند رویدادها — ۱۴ روز اخیر</h2>
        <div className="mt-2 flex h-28 items-end gap-1" dir="ltr">
          {trend.map((d) => {
            const total = d.critical + d.warning + d.info
            return (
              <div key={d.dateKey} className="flex flex-1 flex-col items-center gap-1" title={`${d.dateKey}: 🔴${d.critical} 🟠${d.warning} 🔵${d.info}`}>
                <div className="flex h-24 w-full flex-col justify-end overflow-hidden rounded-sm bg-slate-50">
                  <div className="bg-red-500" style={{ height: `${(d.critical / trendMax) * 100}%` }} />
                  <div className="bg-orange-400" style={{ height: `${(d.warning / trendMax) * 100}%` }} />
                  <div className="bg-sky-400" style={{ height: `${(d.info / trendMax) * 100}%` }} />
                </div>
                <span className="text-[9px] text-slate-400">{total > 0 ? faNumber(total) : ''}</span>
              </div>
            )
          })}
        </div>
        <p className="mt-1 flex gap-3 text-[10px] text-slate-500">
          <span>🔴 بحرانی</span>
          <span>🟠 هشدار</span>
          <span>🔵 اطلاعاتی</span>
        </p>
      </div>

      {/* تب‌ها */}
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['open', 'مشکلات باز'],
            ['history', 'تاریخچه'],
            ['health', 'بررسی‌های سلامت'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium',
              tab === key ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'history' ? (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-2 text-xs">
          <label className="block">
            سطح
            <select value={fSeverity} onChange={(e) => setFSeverity(e.target.value)} className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5">
              <option value="">همه</option>
              <option value="critical">بحرانی</option>
              <option value="warning">هشدار</option>
              <option value="info">اطلاعاتی</option>
            </select>
          </label>
          <label className="block">
            منبع
            <select value={fSource} onChange={(e) => setFSource(e.target.value)} className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5">
              <option value="">همه</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            پروژه
            <select value={fProject} onChange={(e) => setFProject(e.target.value)} className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5">
              <option value="">همه</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            از تاریخ
            <input type="date" value={fFrom} onChange={(e) => setFFrom(e.target.value)} className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5" />
          </label>
          <label className="block">
            تا تاریخ
            <input type="date" value={fTo} onChange={(e) => setFTo(e.target.value)} className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5" />
          </label>
          <label className="flex items-center gap-1 pb-1.5">
            <input type="checkbox" checked={onlyUnack} onChange={(e) => setOnlyUnack(e.target.checked)} />
            فقط تأییدنشده‌ها
          </label>
        </div>
      ) : null}

      <div className="space-y-2">
        {tab === 'open' ? (
          openEvents.length === 0 ? (
            <p className="rounded-lg bg-emerald-50 p-4 text-center text-xs text-emerald-800">✅ مشکل بازی نیست</p>
          ) : (
            openEvents.map(renderRow)
          )
        ) : tab === 'history' ? (
          filteredHistory.length === 0 ? (
            <p className="rounded-lg bg-white p-4 text-center text-xs text-slate-400">رویدادی با این فیلتر نیست</p>
          ) : (
            filteredHistory.map(renderRow)
          )
        ) : initialHealth.length === 0 ? (
          <p className="rounded-lg bg-white p-4 text-center text-xs text-slate-400">هنوز بررسی سلامت ثبت نشده است</p>
        ) : (
          <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border-b p-2 text-right">زمان</th>
                  <th className="border-b p-2 text-right">بخش</th>
                  <th className="border-b p-2 text-right">وضعیت</th>
                  <th className="border-b p-2 text-right">زمان پاسخ</th>
                </tr>
              </thead>
              <tbody>
                {[...initialHealth].reverse().slice(0, 100).map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="border-b p-2">{faDateTime(h.checked_at)}</td>
                    <td className="border-b p-2">{h.component}</td>
                    <td className="border-b p-2">{h.ok ? '✅ سالم' : '🔴 خطا'}</td>
                    <td className="border-b p-2 tabular-nums">{h.response_ms != null ? `${faNumber(h.response_ms)}ms` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* پنل جزئیات */}
      {selected ? (
        <div className="fixed inset-0 z-40 flex items-start justify-end bg-slate-900/30 p-3 sm:items-center" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl border border-slate-200 bg-white p-4 shadow-xl" dir="rtl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {SEVERITY_FA[selected.severity]?.emoji} {selected.title}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {selected.source}
                  {selected.project_id ? ` · ${projectNames.get(selected.project_id) ?? ''}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="بستن">
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-3 space-y-1.5 text-xs leading-6 text-slate-800">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">اولین وقوع</dt>
                <dd>{faDateTime(selected.first_seen_at)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">آخرین وقوع</dt>
                <dd>{faDateTime(selected.last_seen_at)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">تعداد تکرار</dt>
                <dd>{faNumber(selected.occurrence_count)} بار</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">وضعیت</dt>
                <dd>{selected.status === 'open' ? 'باز' : `برطرف‌شده — مدت: ${faDurationMinutes(selected.first_seen_at, selected.resolved_at)}`}</dd>
              </div>
              {selected.details ? (
                <div>
                  <dt className="text-slate-500">جزئیات</dt>
                  <dd className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 p-2 text-[11px] leading-5">{selected.details}</dd>
                </div>
              ) : null}
              {selected.link ? (
                <div>
                  <Link href={selected.link} className="inline-flex items-center gap-1 text-sky-700 underline">
                    صفحه مرتبط <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              ) : null}
              {selected.acknowledged ? (
                <p className="rounded-md bg-emerald-50 p-2 text-[11px] text-emerald-800">
                  بررسی شد توسط {selected.acknowledged_by_name ?? '—'} — {faDateTime(selected.acknowledged_at)}
                </p>
              ) : null}
            </dl>

            <label className="mt-3 block text-[11px] font-medium text-slate-600">
              یادداشت ادمین
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={2}
                placeholder="مثلاً: علت پیدا شد، اصلاح شد"
                className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
              />
            </label>

            {saveMsg ? <p className="mt-2 text-[11px] text-slate-600">{saveMsg}</p> : null}

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving || selected.acknowledged}
                onClick={() => acknowledge(selected, true)}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                بررسی شد
              </button>
              {selected.acknowledged ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => acknowledge(selected, false)}
                  className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                >
                  لغو بررسی
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
