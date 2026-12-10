import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { resolve } from 'path'
function loadEnv() {
  const env = {}
  const p = resolve(process.cwd(), '.env.local')
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i === -1) continue
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '')
  }
  return env
}
const env = loadEnv()
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
async function main() {
  for (const t of ['project_tasks','workshop_packages','task_progress_updates','projects']) {
    const { data, error } = await sb.from(t).select('*').limit(1)
    console.log('==', t, error?.message || '')
    if (data && data[0]) console.log(Object.keys(data[0]).join(', '))
  }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
