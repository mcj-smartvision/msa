import { readFileSync } from 'fs'
import { resolve } from 'path'
import { createServerClient } from '@supabase/ssr'

const envPath = resolve(process.cwd(), '.env.local')
const env = {}
for (const line of readFileSync(envPath, 'utf8').split('\n')) {
  const t = line.trim()
  if (!t || t.startsWith('#')) continue
  const i = t.indexOf('=')
  if (i === -1) continue
  env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '')
}

const url = env.NEXT_PUBLIC_SUPABASE_URL
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const PORT = process.argv[2] || '57481'
const BASE = `http://127.0.0.1:${PORT}`

const cookieMap = new Map()
const client = createServerClient(url, anon, {
  cookies: {
    getAll() {
      return [...cookieMap.entries()].map(([name, value]) => ({ name, value }))
    },
    setAll(cookiesToSet) {
      cookiesToSet.forEach(({ name, value }) => {
        if (value === '') cookieMap.delete(name)
        else cookieMap.set(name, value)
      })
    },
  },
})

const { data, error } = await client.auth.signInWithPassword({
  email: 'test-admin-perf@site.local',
  password: 'TestAdmin123!',
})
if (error) { console.log('signIn FAIL:', error.message); process.exit(1) }
console.log('signIn OK, user:', data.user?.id)

const cookieHeader = [...cookieMap.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
console.log('cookies:', [...cookieMap.keys()])

const routes = ['/dashboard', '/dashboard/manager']
for (const route of routes) {
  // warm-up
  await fetch(`${BASE}${route}`, { headers: { Cookie: cookieHeader }, redirect: 'manual' })
  const times = []
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now()
    const res = await fetch(`${BASE}${route}`, { headers: { Cookie: cookieHeader }, redirect: 'manual' })
    const ms = Date.now() - t0
    times.push(ms)
    const body = await res.text()
    console.log(`${route} run${i + 1}: ${res.status} ${ms}ms (bytes=${body.length})`)
  }
  console.log(`${route} avg=${Math.round(times.reduce((a, b) => a + b, 0) / times.length)}ms  min=${Math.min(...times)}ms`)
}
