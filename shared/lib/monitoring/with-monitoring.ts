/**
 * @file shared/lib/monitoring/with-monitoring.ts
 * @purpose wrapper برای API routeهای مهم — ثبت خودکار خطاها
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/alert
 */

import { NextRequest, NextResponse } from 'next/server'

export interface MonitoringOptions {
  source: string
}

type RouteHandler = (request: NextRequest, context?: any) => Promise<NextResponse> | NextResponse

export function withMonitoring(handler: RouteHandler, options: MonitoringOptions): RouteHandler {
  return async (request: NextRequest, context?: any) => {
    try {
      return await handler(request, context)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const stack = error instanceof Error ? (error.stack ?? '') : ''
      const firstStackLine = stack.split('\n')[1]?.trim().slice(0, 100) ?? ''
      const path = request.nextUrl?.pathname ?? ''
      const dedupeKey = `api:${options.source}:${path}:${message.slice(0, 80)}:${firstStackLine.slice(0, 60)}`

      const { sendAlert } = await import('./alert')
      sendAlert({
        severity: 'critical',
        source: options.source,
        title: `خطا در ${options.source}: ${message.slice(0, 120)}`,
        details: `${request.method} ${path}\n${stack.slice(0, 300)}`,
        dedupeKey,
      })

      return NextResponse.json({ error: 'internal_error' }, { status: 500 })
    }
  }
}
