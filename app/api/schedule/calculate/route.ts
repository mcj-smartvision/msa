/**
 * @file app/api/schedule/calculate/route.ts
 * @purpose ماژول — مسیرها و layout (route)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, features/schedule/lib/run-project-cpm
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { runProjectCpmCalculation } from '@/features/schedule/lib/run-project-cpm'
import { sendAlert } from '@/shared/lib/monitoring/alert'

// این route وابسته به cookies (ورود کاربر) است — هرگز استاتیک ساخته نشود
// بدون این خط، Next.js در build می‌کوشد آن را statically render کند و
// خطای DynamicServerError به‌صورت هشدار اشتباه CPM به تلگرام می‌رود.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET /api/schedule/calculate?projectId=...
 * Runs day-based CPM, upserts schedule_calculations, inserts float_history,
 * then evaluates float consumption / critical alerts into schedule_alerts.
 */
export async function GET(request: NextRequest) {
  let projectId = ''
  try {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    projectId = String(request.nextUrl.searchParams.get('projectId') ?? '').trim()
    if (!projectId) {
      return NextResponse.json({ error: 'projectId is required' }, { status: 400 })
    }

    const admin = await isSystemAdmin(supabase, user.id)
    if (!admin) {
      const { data: member } = await supabase
        .from('project_members')
        .select('id')
        .eq('project_id', projectId)
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle()

      if (!member) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const start = Date.now()
    const result = await runProjectCpmCalculation(supabase, projectId)
    const elapsed = Date.now() - start
    if (elapsed > 10000) {
      sendAlert({
        severity: 'warning',
        source: 'cpm',
        title: 'محاسبهٔ CPM غیرعادی طول کشید',
        details: `زمان اجرا: ${elapsed}ms`,
        projectId,
        dedupeKey: `cpm:slow:${projectId}`,
      })
    }
    return NextResponse.json(result)
  } catch (error) {
    const err = error as Error & { code?: string; cycleIds?: string[] }
    const message = err.message || 'CPM calculation failed'

    if (err.code === 'CYCLE_DETECTED') {
      sendAlert({
        severity: 'warning',
        source: 'cpm',
        title: 'حلقه در وابستگی‌ها (CPM)',
        details: message,
        projectId,
        dedupeKey: `cpm:cycle:${projectId}`,
      })
      return NextResponse.json(
        {
          error: message,
          code: 'CYCLE_DETECTED',
          cycleIds: err.cycleIds ?? [],
        },
        { status: 422 }
      )
    }

    if (err.code === 'NO_ACTIVITIES') {
      return NextResponse.json({ error: message, code: 'NO_ACTIVITIES' }, { status: 400 })
    }

    sendAlert({
      severity: 'warning',
      source: 'cpm',
      title: 'شکست محاسبهٔ CPM',
      details: message,
      projectId,
      dedupeKey: `cpm:fail:${projectId}:${message.slice(0, 60)}`,
    })
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
