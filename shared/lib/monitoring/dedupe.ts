/**
 * @file shared/lib/monitoring/dedupe.ts
 * @purpose جلوگیری از تکرار هشدار و ثبت رویدادهای مانیتورینگ در دیتابیس
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/supabase/service
 */

import { createServiceClient } from '@/shared/lib/supabase/service'
import type { AlertSeverity } from './config'

export interface MonitoringEventRow {
  id: string
  dedupe_key: string
  severity: AlertSeverity
  source: string
  title: string
  details: string | null
  first_seen_at: string
  last_seen_at: string
  occurrence_count: number
  last_sent_at: string | null
  status: 'open' | 'resolved'
  resolved_at: string | null
  acknowledged: boolean
  acknowledged_by: string | null
  acknowledged_at: string | null
  note: string | null
  link: string | null
  project_id: string | null
}

export interface DedupeDecision {
  shouldSend: boolean
  isReminder: boolean // critical still open, reminder every 30 min
  event: MonitoringEventRow | null
  durationMin?: number
}

/**
 * Decide whether an alert should be sent now, based on existing open/resolved event.
 * Side effects: creates/updates the monitoring_events row.
 */
export async function processDedupe(
  dedupeKey: string,
  severity: AlertSeverity,
  source: string,
  title: string,
  details?: string,
  opts?: { projectId?: string; link?: string }
): Promise<DedupeDecision> {
  try {
    const service = createServiceClient()
    const now = new Date().toISOString()

    const { data: existing } = await service
      .from('monitoring_events')
      .select('*')
      .eq('dedupe_key', dedupeKey)
      .order('first_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const row = existing as MonitoringEventRow | null

    // No existing open event -> create and send
    if (!row || row.status === 'resolved') {
      const { data: inserted } = await service
        .from('monitoring_events')
        .insert({
          dedupe_key: dedupeKey,
          severity,
          source,
          title,
          details: details ?? null,
          first_seen_at: now,
          last_seen_at: now,
          occurrence_count: 1,
          last_sent_at: now,
          status: 'open',
          project_id: opts?.projectId ?? null,
          link: opts?.link ?? null,
          acknowledged: false,
        })
        .select('*')
        .single()
      return { shouldSend: true, isReminder: false, event: (inserted as MonitoringEventRow) ?? null }
    }

    // Existing open event -> increment, decide if reminder needed
    const newCount = (row.occurrence_count ?? 1) + 1
    await service
      .from('monitoring_events')
      .update({
        last_seen_at: now,
        occurrence_count: newCount,
        severity,
        title,
        details: details ?? row.details,
      })
      .eq('id', row.id)

    // Critical reminder every 30 min
    if (severity === 'critical' && row.last_sent_at) {
      const lastSent = new Date(row.last_sent_at).getTime()
      if (Date.now() - lastSent >= 30 * 60 * 1000) {
        await service.from('monitoring_events').update({ last_sent_at: now }).eq('id', row.id)
        return { shouldSend: true, isReminder: true, event: { ...row, occurrence_count: newCount } }
      }
    }

    return { shouldSend: false, isReminder: false, event: { ...row, occurrence_count: newCount } }
  } catch (error) {
    console.error('[monitoring/dedupe] error:', error instanceof Error ? error.message : error)
    // On DB failure, still allow sending (better to notify than miss)
    return { shouldSend: true, isReminder: false, event: null }
  }
}

/**
 * Mark an event resolved and return duration in minutes.
 */
export async function resolveEvent(dedupeKey: string): Promise<{ resolved: boolean; durationMin: number; event: MonitoringEventRow | null }> {
  try {
    const service = createServiceClient()
    const now = new Date().toISOString()

    const { data: existing } = await service
      .from('monitoring_events')
      .select('*')
      .eq('dedupe_key', dedupeKey)
      .eq('status', 'open')
      .order('first_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const row = existing as MonitoringEventRow | null
    if (!row) return { resolved: false, durationMin: 0, event: null }

    const durationMin = Math.round((Date.now() - new Date(row.first_seen_at).getTime()) / 60000)
    await service
      .from('monitoring_events')
      .update({ status: 'resolved', resolved_at: now })
      .eq('id', row.id)

    return { resolved: true, durationMin, event: row }
  } catch (error) {
    console.error('[monitoring/dedupe] resolve error:', error instanceof Error ? error.message : error)
    return { resolved: false, durationMin: 0, event: null }
  }
}

export async function getOpenEvents(): Promise<MonitoringEventRow[]> {
  try {
    const service = createServiceClient()
    const { data } = await service
      .from('monitoring_events')
      .select('*')
      .eq('status', 'open')
      .order('first_seen_at', { ascending: false })
    return (data as MonitoringEventRow[]) ?? []
  } catch {
    return []
  }
}

export async function countEventsSince(hours: number, severity?: string): Promise<number> {
  try {
    const service = createServiceClient()
    const since = new Date(Date.now() - hours * 3600000).toISOString()
    let q = service.from('monitoring_events').select('id', { count: 'exact', head: true }).gte('first_seen_at', since)
    if (severity) q = q.eq('severity', severity)
    const { count } = await q
    return count ?? 0
  } catch {
    return 0
  }
}
