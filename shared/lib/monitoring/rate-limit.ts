/**
 * @file shared/lib/monitoring/rate-limit.ts
 * @purpose سقف سراسری ارسال هشدار (حداکثر ۲۰ پیام در دقیقه)
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/config
 */

import { MONITOR_CONFIG } from './config'

// In-memory sliding window. Serverless instances are short-lived, which is fine.
const timestamps: number[] = []
let stormSentAt = 0

export interface RateLimitResult {
  allowed: boolean
  storm: boolean // true if we should send a "storm" summary instead
}

export function checkGlobalRateLimit(): RateLimitResult {
  const now = Date.now()
  const windowStart = now - 60_000
  // prune
  while (timestamps.length > 0 && timestamps[0]! < windowStart) timestamps.shift()

  if (timestamps.length < MONITOR_CONFIG.globalMaxPerMinute) {
    timestamps.push(now)
    return { allowed: true, storm: false }
  }

  // Over limit: send one storm message per minute
  if (now - stormSentAt > 60_000) {
    stormSentAt = now
    return { allowed: false, storm: true }
  }
  return { allowed: false, storm: false }
}
