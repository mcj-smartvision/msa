/**
 * @file shared/lib/monitoring/store.ts
 * @purpose خواندن رویدادها و بررسی‌های سلامت برای مرکز پایش داخل برنامه (فقط ادمین)
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/supabase/service
 */

import { createServiceClient } from '@/shared/lib/supabase/service'
import type { AlertSeverity } from './config'

export interface MonitoringEvent {
  id: string
  dedupe_key: string
  severity: AlertSeverity
  source: string
  title: string
  details: string | null
  link: string | null
  project_id: string | null
  first_seen_at: string
  last_seen_at: string
  occurrence_count: number
  status: 'open' | 'resolved'
  resolved_at: string | null
  acknowledged: boolean
  acknowledged_by: string | null
  acknowledged_by_name: string | null
  acknowledged_at: string | null
  note: string | null
}

export interface HealthCheckRow {
  id: string
  checked_at: string
  ok: boolean
  response_ms: number | null
  component: 'database' | 'api' | 'storage'
  details: string | null
}

export interface MonitoringCenterData {
  events: MonitoringEvent[]
  openEvents: MonitoringEvent[]
  healthChecks: HealthCheckRow[]
  latestHealth: HealthCheckRow[]
  counts: { open: number; critical: number; warning: number; info: number; unacknowledged: number }
  sources: string[]
  projects: { id: string; name: string }[]
}

export async function getMonitoringCenterData(): Promise<MonitoringCenterData> {
  const service = createServiceClient()

  const [eventsRes, healthRes, projectsRes] = await Promise.all([
    service
      .from('monitoring_events')
      .select('*')
      .order('first_seen_at', { ascending: false })
      .limit(500),
    service
      .from('health_checks')
      .select('*')
      .gte('checked_at', new Date(Date.now() - 24 * 3600 * 1000).toISOString())
      .order('checked_at', { ascending: true })
      .limit(2000),
    service.from('projects').select('id, name').order('name'),
  ])

  const rawEvents = (eventsRes.data ?? []) as Record<string, unknown>[]

  // نام تأییدکننده‌ها
  const ackIds = [...new Set(rawEvents.map((e) => e.acknowledged_by as string | null).filter(Boolean))] as string[]
  let ackNames = new Map<string, string>()
  if (ackIds.length) {
    const { data } = await service.from('profiles').select('id, full_name').in('id', ackIds)
    ackNames = new Map(((data ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]))
  }

  const events: MonitoringEvent[] = rawEvents.map((e) => ({
    id: e.id as string,
    dedupe_key: e.dedupe_key as string,
    severity: e.severity as AlertSeverity,
    source: e.source as string,
    title: e.title as string,
    details: (e.details as string | null) ?? null,
    link: (e.link as string | null) ?? null,
    project_id: (e.project_id as string | null) ?? null,
    first_seen_at: e.first_seen_at as string,
    last_seen_at: e.last_seen_at as string,
    occurrence_count: (e.occurrence_count as number) ?? 1,
    status: e.status as 'open' | 'resolved',
    resolved_at: (e.resolved_at as string | null) ?? null,
    acknowledged: Boolean(e.acknowledged),
    acknowledged_by: (e.acknowledged_by as string | null) ?? null,
    acknowledged_by_name: ackIds.length ? (ackNames.get(e.acknowledged_by as string) ?? null) : null,
    acknowledged_at: (e.acknowledged_at as string | null) ?? null,
    note: (e.note as string | null) ?? null,
  }))

  const healthChecks = (healthRes.data ?? []) as HealthCheckRow[]
  const latestHealth = ['database', 'api', 'storage']
    .map((c) => [...healthChecks].reverse().find((h) => h.component === c))
    .filter((h): h is HealthCheckRow => Boolean(h))

  const openEvents = events.filter((e) => e.status === 'open')
  const counts = {
    open: openEvents.length,
    critical: openEvents.filter((e) => e.severity === 'critical' && !e.acknowledged).length,
    warning: openEvents.filter((e) => e.severity === 'warning' && !e.acknowledged).length,
    info: openEvents.filter((e) => e.severity === 'info' && !e.acknowledged).length,
    unacknowledged: openEvents.filter((e) => !e.acknowledged).length,
  }

  const sources = [...new Set(events.map((e) => e.source))].sort()

  return {
    events,
    openEvents,
    healthChecks,
    latestHealth,
    counts,
    sources,
    projects: (projectsRes.data ?? []) as { id: string; name: string }[],
  }
}
