import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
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
const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
const sb = createClient(url, key, { auth: { persistSession: false } })

const TABLES = [
  'project_tasks',
  'workshop_packages',
  'task_progress_updates',
  'package_progress_updates',
  'project_overhead_workbooks',
  'projects',
  'employer_purchases',
  'employer_purchase_allocations',
  'project_budget_components',
]

async function dumpTable(name) {
  const rows = []
  const pageSize = 1000
  let from = 0
  while (true) {
    const { data, error } = await sb.from(name).select('*').range(from, from + pageSize - 1)
    if (error) {
      if (/does not exist|schema cache|42P01/i.test(error.message)) {
        console.log(`  ${name}: table not found, skipping`)
        return null
      }
      throw new Error(`${name}: ${error.message}`)
    }
    if (!data || data.length === 0) break
    rows.push(...data)
    if (data.length < pageSize) break
    from += pageSize
  }
  console.log(`  ${name}: ${rows.length} rows`)
  return rows
}

async function main() {
  const out = {}
  for (const t of TABLES) {
    out[t] = await dumpTable(t)
  }
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = resolve(process.cwd(), 'backups')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const path = resolve(dir, `backup-phase1-progress-${ts}.json`)
  writeFileSync(path, JSON.stringify(out, null, 2), 'utf8')
  console.log(`\nBackup written: ${path}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
