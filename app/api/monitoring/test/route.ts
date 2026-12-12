/**
 * @file app/api/monitoring/test/route.ts
 * @purpose endpoint تست هشدار — محافظت‌شده با MONITOR_CRON_SECRET
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/*
 */

import { NextRequest, NextResponse } from 'next/server'
import { monitorCronSecret } from '@/shared/lib/monitoring/config'
import { sendAlert } from '@/shared/lib/monitoring/alert'

export const dynamic = 'force-dynamic'

function authorized(request: NextRequest): boolean {
  const secret = monitorCronSecret()
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  const querySecret = request.nextUrl.searchParams.get('secret') ?? ''
  const monitorHeader = request.headers.get('x-monitor-secret') ?? ''
  return bearer === secret || querySecret === secret || monitorHeader === secret
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const projectId = body?.projectId ?? '023edfc0-6021-4969-a419-b3bdf2ee88fd'

  // Send one of each severity
  sendAlert({
    severity: 'critical',
    source: 'test',
    title: 'تست هشدار بحرانی',
    details: 'این یک پیام تست است.',
    projectId,
    dedupeKey: `test:critical:${Date.now()}`,
  })
  sendAlert({
    severity: 'warning',
    source: 'test',
    title: 'تست هشدار هشدار',
    details: 'این یک پیام تست است.',
    projectId,
    dedupeKey: `test:warning:${Date.now()}`,
  })
  sendAlert({
    severity: 'info',
    source: 'test',
    title: 'تست هشدار اطلاعاتی',
    details: 'این یک پیام تست است.',
    projectId,
    dedupeKey: `test:info:${Date.now()}`,
  })

  return NextResponse.json({ ok: true, message: '3 test alerts queued (critical, warning, info)' })
}

export async function GET(request: NextRequest) {
  return POST(request)
}
