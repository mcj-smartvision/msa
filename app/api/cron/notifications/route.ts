/**
 * @file app/api/cron/notifications/route.ts
 * @purpose پردازشگر صف اعلان (Vercel Cron) — تلاش مجدد ارسال‌های ناموفق
 * @safe-to-edit CAREFUL
 * @affects صف اعلان
 * @depends-on shared/lib/supabase/service, features/notifications/lib/outbox
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { processOutbox } from '@/features/notifications/lib/outbox'

export const maxDuration = 60

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  return bearer === secret || request.nextUrl.searchParams.get('secret') === secret
}

async function run(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  try {
    const result = await processOutbox(createServiceClient(), 200)
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'outbox failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Vercel Cron calls GET; POST is for manual runs.
export async function GET(request: NextRequest) {
  return run(request)
}

export async function POST(request: NextRequest) {
  return run(request)
}
