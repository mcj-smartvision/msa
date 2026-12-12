/**
 * @file shared/lib/monitoring/health-store.ts
 * @purpose ثبت نتیجه بررسی سلامت در جدول health_checks
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/supabase/service
 */

import { createServiceClient } from '@/shared/lib/supabase/service'

export type HealthComponent = 'database' | 'api' | 'storage'

export async function recordHealthChecks(
  rows: { component: HealthComponent; ok: boolean; ms: number; error?: string }[]
) {
  try {
    const service = createServiceClient()
    const now = new Date().toISOString()
    await service.from('health_checks').insert(
      rows.map((r) => ({
        checked_at: now,
        ok: r.ok,
        response_ms: Math.round(r.ms),
        component: r.component,
        details: r.error ? r.error.slice(0, 400) : null,
      }))
    )
  } catch {
    /* never break health endpoint */
  }
}
