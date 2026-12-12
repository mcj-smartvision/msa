/**
 * @file instrumentation.ts
 * @purpose قلاب خطای سرور — هر خطای ۵۰۰ و استثنای مدیریت‌نشده به sendAlert می‌رسد
 * @safe-to-edit CAREFUL
 * @affects مانیتورینگ
 * @depends-on shared/lib/monitoring/alert
 */

export async function register() {
  // No-op for now; can be used for init
}

export async function onRequestError(
  err: unknown,
  request: { path: string; method: string; headers: Record<string, string | string[] | undefined> },
  context: { routerKind: string; routePath: string; routeType: string }
) {
  try {
    const { sendAlert } = await import('@/shared/lib/monitoring/alert')
    const message = err instanceof Error ? err.message : String(err)
    const stack = err instanceof Error ? (err.stack ?? '') : ''
    const firstStackLine = stack.split('\n')[1]?.trim().slice(0, 100) ?? ''
    const dedupeKey = `server:${request.path}:${message.slice(0, 80)}:${firstStackLine.slice(0, 60)}`

    sendAlert({
      severity: 'critical',
      source: 'server-error',
      title: `خطای سرور ۵۰۰: ${request.method} ${request.path}`,
      details: `مسیر: ${context.routePath}\nپیام: ${message}\nStack: ${stack.slice(0, 300)}`,
      dedupeKey,
    })
  } catch {
    // Never let monitoring break error handling
  }
}
