/**
 * @file app/api/monitoring/health/route.ts
 * @purpose بررسی سلامت دوره‌ای — محافظت‌شده با MONITOR_CRON_SECRET
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/*
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { monitorCronSecret, MONITOR_CONFIG } from '@/shared/lib/monitoring/config'
import { sendAlert, resolveAlert } from '@/shared/lib/monitoring/alert'
import { recordHealthChecks } from '@/shared/lib/monitoring/health-store'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

function authorized(request: NextRequest): boolean {
  const secret = monitorCronSecret()
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  const querySecret = request.nextUrl.searchParams.get('secret') ?? ''
  const monitorHeader = request.headers.get('x-monitor-secret') ?? ''
  return bearer === secret || querySecret === secret || monitorHeader === secret
}

// Track consecutive failures in-memory (per instance)
const failureCounts: Record<string, number> = {}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const results: Record<string, { ok: boolean; ms: number; error?: string }> = {}

  // 1. Supabase connection
  const sbStart = Date.now()
  try {
    const service = createServiceClient()
    const { error } = await service.from('projects').select('id').limit(1)
    const ms = Date.now() - sbStart
    if (error) {
      results.supabase = { ok: false, ms, error: error.message }
    } else {
      results.supabase = { ok: true, ms }
      if (ms > MONITOR_CONFIG.slowThresholdMs) {
        sendAlert({
          severity: 'warning',
          source: 'health-check',
          title: 'کندی اتصال به دیتابیس',
          details: `زمان پاسخ ${ms}ms (آستانه ${MONITOR_CONFIG.slowThresholdMs}ms)`,
          dedupeKey: 'health:supabase:slow',
        })
      } else {
        resolveAlert('health:supabase:slow', 'کندی اتصال به دیتابیس', 'health-check')
      }
    }
  } catch (error) {
    const ms = Date.now() - sbStart
    results.supabase = { ok: false, ms, error: error instanceof Error ? error.message : 'unknown' }
  }

  // 2. Critical API: CPM calculation (lightweight ping via a simple query)
  const cpmStart = Date.now()
  try {
    const service = createServiceClient()
    const { error } = await service.from('project_tasks').select('id').limit(1)
    const ms = Date.now() - cpmStart
    results.cpm_api = { ok: !error, ms, error: error?.message }
  } catch (error) {
    results.cpm_api = { ok: false, ms: Date.now() - cpmStart, error: error instanceof Error ? error.message : 'unknown' }
  }

  // 3. Overhead allocation table
  const ohStart = Date.now()
  try {
    const service = createServiceClient()
    const { error } = await service.from('overhead_allocations').select('id').limit(1)
    const ms = Date.now() - ohStart
    results.overhead = { ok: !error, ms, error: error?.message }
  } catch (error) {
    results.overhead = { ok: false, ms: Date.now() - ohStart, error: error instanceof Error ? error.message : 'unknown' }
  }

  // 4. Storage (if used)
  const stStart = Date.now()
  try {
    const service = createServiceClient()
    const { data, error } = await service.storage.listBuckets()
    const ms = Date.now() - stStart
    results.storage = { ok: !error, ms, error: error?.message }
  } catch (error) {
    results.storage = { ok: false, ms: Date.now() - stStart, error: error instanceof Error ? error.message : 'unknown' }
  }

  // Evaluate consecutive failures for critical alerts
  const checks = ['supabase', 'cpm_api', 'overhead', 'storage'] as const
  for (const key of checks) {
    const r = results[key]
    const fk = `health:${key}`
    if (!r.ok) {
      failureCounts[fk] = (failureCounts[fk] ?? 0) + 1
      if (failureCounts[fk]! >= MONITOR_CONFIG.consecutiveFailuresBeforeAlert) {
        sendAlert({
          severity: 'critical',
          source: 'health-check',
          title: `سرویس ${key} در دسترس نیست`,
          details: `شکست متوالی: ${failureCounts[fk]} بار. خطا: ${r.error ?? 'unknown'}`,
          dedupeKey: fk,
        })
      }
    } else {
      if (failureCounts[fk]) {
        // Recovered
        resolveAlert(fk, `سرویس ${key} در دسترس نیست`, 'health-check')
      }
      failureCounts[fk] = 0
    }
  }

  // ثبت در جدول health_checks (تاریخچه مرکز پایش)
  await recordHealthChecks([
    { component: 'database', ok: results.supabase.ok, ms: results.supabase.ms, error: results.supabase.error },
    { component: 'api', ok: results.cpm_api.ok && results.overhead.ok, ms: Math.max(results.cpm_api.ms, results.overhead.ms), error: results.cpm_api.error ?? results.overhead.error },
    { component: 'storage', ok: results.storage.ok, ms: results.storage.ms, error: results.storage.error },
  ])

  const allOk = Object.values(results).every((r) => r.ok)
  return NextResponse.json({
    status: allOk ? 'ok' : 'degraded',
    checks: results,
    timestamp: new Date().toISOString(),
  }, { status: allOk ? 200 : 503 })
}

export async function POST(request: NextRequest) {
  return GET(request)
}
