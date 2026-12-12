/**
 * @file app/api/cron/monitoring-daily/route.ts
 * @purpose گزارش صبحگاهی و بررسی یکپارچگی داده — Vercel Cron روزانه
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/*
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { monitorCronSecret } from '@/shared/lib/monitoring/config'
import { sendAlert } from '@/shared/lib/monitoring/alert'
import { formatDailyReport } from '@/shared/lib/monitoring/format'
import { sendMonitorMessage } from '@/shared/lib/monitoring/telegram'
import { getOpenEvents, countEventsSince } from '@/shared/lib/monitoring/dedupe'
import { tehranDateIso } from '@/shared/lib/time/tehran'

export const maxDuration = 60

function authorized(request: NextRequest): boolean {
  const secret = monitorCronSecret()
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  return bearer === secret || request.nextUrl.searchParams.get('secret') === secret
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  try {
    const service = createServiceClient()
    const now = Date.now()
    const dateStr = tehranDateIso(now)

    // Count events in last 24h
    const criticalCount = await countEventsSince(24, 'critical')
    const warningCount = await countEventsSince(24, 'warning')
    const infoCount = await countEventsSince(24, 'info')

    // Open issues
    const openEvents = await getOpenEvents()

    // Business logic checks (nightly scan)
    const issues: string[] = []

    // Check 1: overhead allocation integrity (sum of allocations per month == total)
    try {
      const { data: allocs } = await service
        .from('overhead_allocations')
        .select('month_label, allocated_amount, total_overhead')
        .limit(10000)
      if (allocs) {
        const byMonth = new Map<string, { alloc: number; total: number }>()
        for (const a of allocs as any[]) {
          const m = a.month_label
          if (!byMonth.has(m)) byMonth.set(m, { alloc: 0, total: a.total_overhead ?? 0 })
          byMonth.get(m)!.alloc += a.allocated_amount ?? 0
        }
        for (const [m, v] of byMonth) {
          if (Math.abs(v.alloc - v.total) > 1) {
            issues.push(`تخصیص بالاسری ناهمخوان — ماه ${m}: ${v.alloc} vs ${v.total}`)
            sendAlert({
              severity: 'critical',
              source: 'integrity-check',
              title: `تخصیص بالاسری ناهمخوان — ${m}`,
              details: `جمع تخصیص‌یافته ${v.alloc} ≠ کل بالاسری ${v.total}`,
              dedupeKey: `integrity:overhead-alloc:${m}`,
            })
          }
        }
      }
    } catch (e) {
      console.error('[monitoring-daily] overhead check error:', e)
    }

    // Check 2: weight sum integrity (children sum == parent weight)
    try {
      const { data: tasks } = await service
        .from('project_tasks')
        .select('id, parent_id, weight')
        .limit(100000)
      if (tasks) {
        const childrenByParent = new Map<string, number>()
        for (const t of tasks as any[]) {
          if (t.parent_id) {
            childrenByParent.set(t.parent_id, (childrenByParent.get(t.parent_id) ?? 0) + (t.weight ?? 0))
          }
        }
        // Compare children sum to parent weight
        const taskMap = new Map((tasks as any[]).map((t: any) => [t.id, t]))
        for (const [parentId, childSum] of childrenByParent) {
          const parent = taskMap.get(parentId)
          if (parent && parent.weight != null) {
            if (Math.abs(childSum - parent.weight) > 0.001) {
              issues.push(`جمع وزن‌های فرزند ≠ وزن والد — ${parentId}`)
            }
          }
        }
        // Total weight check (root tasks sum == 100)
        const roots = (tasks as any[]).filter((t: any) => !t.parent_id)
        const rootSum = roots.reduce((s: number, t: any) => s + (t.weight ?? 0), 0)
        if (roots.length > 0 && Math.abs(rootSum - 100) > 0.1) {
          issues.push(`جمع وزن کل ≠ ۱۰۰ (${rootSum.toFixed(2)})`)
          sendAlert({
            severity: 'warning',
            source: 'integrity-check',
            title: 'جمع وزن کل پروژه ≠ ۱۰۰',
            details: `جمع وزن ریشه‌ها: ${rootSum.toFixed(4)}`,
            dedupeKey: 'integrity:weight-total',
          })
        }
      }
    } catch (e) {
      console.error('[monitoring-daily] weight check error:', e)
    }

    // Check 3: progress regression (cumulative progress decreased)
    try {
      const { data: progress } = await service
        .from('monthly_project_progress')
        .select('project_id, month_label, cumulative_progress')
        .order('month_label', { ascending: true })
        .limit(10000)
      if (progress) {
        const byProject = new Map<string, any[]>()
        for (const p of progress as any[]) {
          if (!byProject.has(p.project_id)) byProject.set(p.project_id, [])
          byProject.get(p.project_id)!.push(p)
        }
        for (const [pid, rows] of byProject) {
          for (let i = 1; i < rows.length; i++) {
            if (rows[i].cumulative_progress < rows[i - 1].cumulative_progress) {
              issues.push(`پیشرفت تجمعی کاهشی — پروژه ${pid}`)
            }
          }
        }
      }
    } catch (e) {
      console.error('[monitoring-daily] progress check error:', e)
    }

    // Check 4: statement cumulative regression
    try {
      const { data: stmts } = await service
        .from('contractor_activity_statements')
        .select('project_id, period, cumulative_percent')
        .order('period', { ascending: true })
        .limit(10000)
      if (stmts) {
        const byProject = new Map<string, any[]>()
        for (const s of stmts as any[]) {
          if (!byProject.has(s.project_id)) byProject.set(s.project_id, [])
          byProject.get(s.project_id)!.push(s)
        }
        for (const [pid, rows] of byProject) {
          for (let i = 1; i < rows.length; i++) {
            if (rows[i].cumulative_percent < rows[i - 1].cumulative_percent) {
              issues.push(`درصد تجمعی صورت‌وضعیت کاهشی — پروژه ${pid}`)
            }
          }
        }
      }
    } catch (e) {
      console.error('[monitoring-daily] statement check error:', e)
    }

    // Overall status
    const overall = openEvents.length === 0 && issues.length === 0 ? '✅ سالم' : openEvents.some(e => e.severity === 'critical') ? '🔴 مشکل بحرانی' : '🟠 هشدار'

    // Send daily report
    const msg = formatDailyReport({
      date: dateStr,
      overall,
      criticalCount,
      warningCount,
      infoCount,
      openIssues: openEvents.length,
      noProgressMonths: 0,
      openIssueDetails: openEvents.map((e) => `${e.title} (${e.source})`),
    })
    await sendMonitorMessage(msg, { disableNotification: true })

    // Cleanup: حذف بررسی‌های سلامت قدیمی‌تر از ۳۰ روز
    try {
      const cutoff = new Date(now - 30 * 24 * 3600 * 1000).toISOString()
      await service.from('health_checks').delete().lt('checked_at', cutoff)
    } catch {
      /* ignore */
    }

    // Resolve recovered issues (if open events no longer triggered, they stay open until next check resolves)
    // Ping Healthchecks.io style: not needed here

    return NextResponse.json({
      ok: true,
      date: dateStr,
      overall,
      criticalCount,
      warningCount,
      infoCount,
      openIssues: openEvents.length,
      integrityIssues: issues,
    })
  } catch (error) {
    console.error('[monitoring-daily] failed:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'failed' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return GET(request)
}
