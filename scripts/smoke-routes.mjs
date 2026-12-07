/**
 * Deployment smoke test.
 *
 *   node scripts/smoke-routes.mjs
 *   SMOKE_BASE_URL=http://127.0.0.1:3000 node scripts/smoke-routes.mjs
 *
 * Without a session it proves the app is up and that protected routes still
 * redirect to /login instead of crashing (5xx). Pass a browser cookie string in
 * SMOKE_COOKIE to also assert that signed-in routes render (200).
 */

const BASE = (process.env.SMOKE_BASE_URL || 'https://msa-beige.vercel.app').replace(/\/$/, '')
const COOKIE = process.env.SMOKE_COOKIE || ''

// /signup is invite-only and redirects to /login by design.
const PUBLIC_ROUTES = [
  { path: '/login', statuses: [200] },
  { path: '/signup', statuses: [200, 307] },
  { path: '/forgot-password', statuses: [200] },
]

const PROTECTED_ROUTES = [
  '/dashboard',
  '/dashboard/manager',
  '/dashboard/site-supervisor',
  '/dashboard/technical-office',
  '/dashboard/accountant',
  '/dashboard/storekeeper',
  '/dashboard/security',
  '/dashboard/qc',
  '/dashboard/hse',
  '/dashboard/procurement',
  '/dashboard/project-manager',
  '/admin',
  '/admin/members',
  '/admin/projects',
  '/admin/members/new',
  '/settings',
  '/reports',
  '/reports/new',
  '/site-ops',
  '/site-ops/today',
  '/site-ops/daily-plans',
  '/site-ops/approvals',
  '/site-ops/exceptions',
  '/site-ops/flags',
  '/site-ops/schedule',
  '/site-ops/reports/daily',
  '/finance/costs',
  '/finance/expenses',
  '/finance/payables',
  '/project-directory',
  '/project/subcontractors',
]

const results = []

function record(name, ok, detail) {
  results.push({ name, ok, detail })
}

async function check(path, expected) {
  const url = BASE + path
  try {
    const res = await fetch(url, {
      redirect: 'manual',
      headers: COOKIE ? { cookie: COOKIE } : {},
    })
    const location = res.headers.get('location') || ''
    const ok = expected(res.status, location)
    record(path, ok, `${res.status}${location ? ` → ${location.replace(BASE, '')}` : ''}`)
  } catch (error) {
    record(path, false, `network error: ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function main() {
  console.log(`smoke: ${BASE}${COOKIE ? ' (with session cookie)' : ' (anonymous)'}`)

  try {
    const res = await fetch(`${BASE}/api/health`)
    const body = await res.json().catch(() => null)
    record('/api/health', res.status === 200 && body?.status === 'ok', `${res.status} ${body?.status ?? 'unreadable'}`)
  } catch (error) {
    record('/api/health', false, `network error: ${error instanceof Error ? error.message : String(error)}`)
  }

  for (const route of PUBLIC_ROUTES) {
    await check(route.path, (status) => route.statuses.includes(status))
  }

  for (const path of PROTECTED_ROUTES) {
    await check(
      path,
      COOKIE ? (status) => status === 200 : (status, location) => status === 307 || (status === 302 && location.includes('/login'))
    )
  }

  const failed = results.filter((r) => !r.ok)
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`)

  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length > 0) {
    console.error(`FAILED: ${failed.length} route(s): ${failed.map((r) => r.name).join(', ')}`)
    process.exit(1)
  }
}

await main()
