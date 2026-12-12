/**
 * @file shared/lib/monitoring/alert.ts
 * @purpose سرویس مرکزی ارسال هشدار — تمام هشدارهای برنامه فقط از این تابع عبور می‌کنن
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/*
 */

import type { AlertSeverity } from './config'
import { monitorConfigured } from './config'
import { checkGlobalRateLimit } from './rate-limit'
import { processDedupe, resolveEvent } from './dedupe'
import { sendMonitorMessage } from './telegram'
import { formatAlertMessage, formatRecoveryMessage, formatStormMessage } from './format'

export interface SendAlertInput {
  severity: AlertSeverity
  source: string
  title: string
  details?: string
  projectId?: string
  link?: string
  dedupeKey: string
}

/**
 * Central alert entry point. Fire-and-forget, never throws, never blocks.
 * Safe to call from anywhere (server or API routes).
 */
export function sendAlert(input: SendAlertInput): void {
  // Run async without awaiting — fire and forget
  void (async () => {
    try {
      if (!monitorConfigured()) return

      // Global rate limit
      const rl = checkGlobalRateLimit()
      if (!rl.allowed) {
        if (rl.storm) {
          await sendMonitorMessage(formatStormMessage(rl ? 20 : 20), { disableNotification: true })
        }
        return
      }

      const decision = await processDedupe(
        input.dedupeKey,
        input.severity,
        input.source,
        input.title,
        input.details,
        { projectId: input.projectId, link: input.link }
      )

      if (!decision.shouldSend) return

      const isReminder = decision.isReminder
      const extra = isReminder
        ? { occurrenceCount: decision.event?.occurrence_count, firstSeenAt: decision.event ? new Date(decision.event.first_seen_at).getTime() : undefined }
        : { occurrenceCount: decision.event?.occurrence_count }

      const text = formatAlertMessage(input, extra)

      const disableNotification = input.severity !== 'critical'
      const result = await sendMonitorMessage(text, { disableNotification })

      if (!result.ok) {
        // Log only — never re-alert via this service (prevent infinite loop)
        console.error('[monitoring/alert] telegram send failed (not re-alerting):', result.error)
      } else {
        // Update last_sent_at
        if (decision.event?.id) {
          try {
            const { createServiceClient } = await import('@/shared/lib/supabase/service')
            const service = createServiceClient()
            await service.from('monitoring_events').update({ last_sent_at: new Date().toISOString() }).eq('id', decision.event.id)
          } catch {
            /* ignore */
          }
        }
      }
    } catch (error) {
      // Never let monitoring break the app
      console.error('[monitoring/alert] unexpected error:', error instanceof Error ? error.message : error)
    }
  })()
}

/**
 * Resolve an alert (mark resolved + send recovery message).
 */
export function resolveAlert(dedupeKey: string, originalTitle: string, source: string, projectId?: string, link?: string): void {
  void (async () => {
    try {
      if (!monitorConfigured()) return
      const { resolved, durationMin, event } = await resolveEvent(dedupeKey)
      if (!resolved || !event) return

      const text = formatRecoveryMessage(
        { severity: event.severity, source, title: originalTitle, projectId, link, dedupeKey },
        durationMin
      )
      await sendMonitorMessage(text, { disableNotification: true })
    } catch (error) {
      console.error('[monitoring/alert] resolve error:', error instanceof Error ? error.message : error)
    }
  })()
}
