/**
 * @file app/api/monitoring/client-error/route.ts
 * @purpose دریافت خطاهای سمت کلاینت — با rate limit
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/*
 */

import { NextRequest, NextResponse } from 'next/server'
import { sendAlert } from '@/shared/lib/monitoring/alert'

export const dynamic = 'force-dynamic'

// Per-user rate limit: max 5 errors per minute
const buckets = new Map<string, number[]>()

function isRateLimited(key: string): boolean {
  const now = Date.now()
  const windowStart = now - 60_000
  const hits = (buckets.get(key) ?? []).filter((t) => t > windowStart)
  hits.push(now)
  buckets.set(key, hits)
  if (buckets.size > 5000) buckets.clear()
  return hits.length > 5
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const message = String(body?.message ?? '').slice(0, 500)
    const stack = String(body?.stack ?? '').slice(0, 1000)
    const url = String(body?.url ?? '').slice(0, 500)
    const userId = String(body?.userId ?? 'anon').slice(0, 100)

    if (!message) {
      return NextResponse.json({ ok: true })
    }

    // خطاهای کتابخانه/رندر (React #422 و #425) را هشدار نکن — نویز هستند
    const noisy = /Minified React error #\d+/.test(message)
    if (noisy) {
      return NextResponse.json({ ok: true, skipped: true })
    }

    const key = `client:${userId}`
    if (isRateLimited(key)) {
      return NextResponse.json({ ok: true, rateLimited: true })
    }

    // Build dedupe key from url + error type + first line of stack
    const firstStackLine = stack.split('\n')[0]?.trim().slice(0, 100) ?? ''
    const dedupeKey = `client:${url}:${message.slice(0, 80)}:${firstStackLine.slice(0, 60)}`

    sendAlert({
      severity: 'warning',
      source: 'client-error',
      title: `خطای سمت کلاینت: ${message.slice(0, 120)}`,
      details: `URL: ${url}\nStack: ${stack.slice(0, 300)}`,
      dedupeKey,
    })

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: true })
  }
}
