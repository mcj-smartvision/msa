'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { HeartPulse, Loader2 } from 'lucide-react'
import { createClient } from '@/shared/lib/supabase/client'
import { cn } from '@/shared/lib/utils'
import { SEVERITY_FA, faDateTime, faNumber, faRelative } from '@/shared/lib/monitoring/format-fa'

export interface HeaderEvent {
  id: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  source: string
  occurrence_count: number
  first_seen_at: string
  acknowledged: boolean
}

interface Props {
  initialEvents: HeaderEvent[]
  initialLatestHealthAt: string | null
}

export function MonitoringHeaderIcon({ initialEvents, initialLatestHealthAt }: Props) {
  const [events, setEvents] = useState<HeaderEvent[]>(initialEvents)
  const [open, setOpen] = useState(false)
  const [flash, setFlash] = useState(false)
  const [latestHealthAt, setLatestHealthAt] = useState<string | null>(initialLatestHealthAt)
  const boxRef = useRef<HTMLDivElement>(null)
  const prevCriticalRef = useRef(initialEvents.some((e) => e.severity === 'critical'))

  // بارگذاری اولیه از سرور با Realtime روی همان جدول (بدون رفرش)
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('monitoring-header')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'monitoring_events' },
        () => {
          // دوباره‌خوانی ساده و مطمئن؛ Realtime فقط تریگر است
          void (async () => {
            const { data } = await supabase
              .from('monitoring_events')
              .select('id, severity, title, source, occurrence_count, first_seen_at, acknowledged, status')
              .eq('status', 'open')
              .order('first_seen_at', { ascending: false })
              .limit(50)
            if (data) {
              const rows = (data as (HeaderEvent & { status?: string })[]).map((r) => ({ ...r, status: undefined })).filter((r) => (r as { status?: string }).status !== 'resolved')
              const hasCritical = rows.some((r) => r.severity === 'critical')
              if (hasCritical && !prevCriticalRef.current) {
                setFlash(true)
                window.setTimeout(() => setFlash(false), 2000)
              }
              prevCriticalRef.current = hasCritical
              setEvents(rows)
            }
          })()
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'health_checks' },
        (payload) => {
          const row = payload.new as { checked_at?: string }
          if (row.checked_at) setLatestHealthAt(row.checked_at)
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          // تریگر Realtime در دسترس نیست؛ هدر با داده سرور می‌ماند
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  // بستن با کلیک بیرون
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const unack = events.filter((e) => !e.acknowledged)
  const hasCritical = unack.some((e) => e.severity === 'critical')
  const hasWarning = unack.some((e) => e.severity === 'warning')
  const badgeCount = events.length // تأیید نشده فقط؟ طبق بخش ۵: شمارنده = openها؛ رنگ = openِ تأییدنشده
  const colorClass = hasCritical
    ? 'bg-red-100 text-red-700 ring-red-200'
    : hasWarning
      ? 'bg-orange-100 text-orange-700 ring-orange-200'
      : 'bg-emerald-100 text-emerald-700 ring-emerald-200'

  return (
    <div ref={boxRef} className="relative" dir="rtl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="مرکز پایش سیستم"
        title="مرکز پایش سیستم"
        className={cn(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-full ring-1 transition',
          colorClass,
          flash && 'animate-ping-once'
        )}
        style={flash ? { animation: 'monitoring-flash 0.6s ease-in-out 3' } : undefined}
      >
        <HeartPulse className="h-5 w-5" />
        {badgeCount > 0 ? (
          <span className="absolute -top-1 -left-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {faNumber(badgeCount)}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute left-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-xs font-bold text-slate-800">مرکز پایش سیستم</span>
            <span className="text-[10px] text-slate-400">
              {events.length === 0 ? 'همه‌چیز سالم است' : `${faNumber(events.length)} مشکل باز`}
            </span>
          </div>

          <div className="max-h-[320px] overflow-auto px-2 py-1">
            {events.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-emerald-700">✅ مشکل بازی نیست</p>
            ) : (
              events.slice(0, 10).map((e) => (
                <div key={e.id} className="rounded-md px-2 py-1.5 hover:bg-slate-50">
                  <div className="flex items-start gap-1.5 text-xs">
                    <span>{SEVERITY_FA[e.severity]?.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">{e.title}</span>
                      <span className="block text-[10px] text-slate-400">
                        {e.source} · {faDateTime(e.first_seen_at)} · تکرار {faNumber(e.occurrence_count)}
                        {e.acknowledged ? ' · بررسی شد' : ''}
                      </span>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-3 py-2">
            <p className="text-[10px] text-slate-400">
              {latestHealthAt
                ? `آخرین بررسی سلامت: ${faRelative(latestHealthAt)} (${faDateTime(latestHealthAt)})`
                : 'بررسی سلامت هنوز ثبت نشده است'}
            </p>
            <Link
              href="/dashboard/monitoring"
              className="mt-1.5 inline-block rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              onClick={() => setOpen(false)}
            >
              مشاهده همه
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  )
}
