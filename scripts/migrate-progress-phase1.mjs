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

async function fetchAll(table, cols) {
  const rows = []
  let from = 0
  while (true) {
    const { data, error } = await sb.from(table).select(cols).range(from, from + 999)
    if (error) { console.error(table, error.message); return rows }
    if (!data || data.length === 0) break
    rows.push(...data)
    if (data.length < 1000) break
    from += 1000
  }
  return rows
}

async function main() {
  // 1. Resolve conflicts + dedupe in task_progress_updates
  const updates = await fetchAll('task_progress_updates', 'id,task_id,progress_date,percent_complete,created_at')
  const groups = new Map()
  for (const u of updates) {
    const key = `${u.task_id}|${u.progress_date}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(u)
  }
  let deleted = 0
  for (const [key, rows] of groups) {
    if (rows.length <= 1) continue
    // keep latest created_at
    const sorted = [...rows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    const keep = sorted[0]
    const toDelete = sorted.slice(1).map(r => r.id)
    for (const id of toDelete) {
      const { error } = await sb.from('task_progress_updates').delete().eq('id', id)
      if (error) console.error('delete err', id, error.message)
      else deleted++
    }
    console.log(`group ${key}: kept ${keep.id} (${keep.percent_complete}%), deleted ${toDelete.length}`)
  }
  console.log(`Deleted ${deleted} duplicate/conflict rows`)

  // 2. Migrate stored percents for tasks without any update
  const tasks = await fetchAll('project_tasks', 'id,project_id,physical_percent_complete,percent_complete,status_date,created_at')
  const remaining = await fetchAll('task_progress_updates', 'task_id')
  const hasUpdate = new Set(remaining.map(r => r.task_id))
  const toMigrate = tasks.filter(t => {
    const p = t.physical_percent_complete ?? t.percent_complete
    return p !== null && p !== undefined && Number(p) > 0 && !hasUpdate.has(t.id)
  })
  console.log(`Tasks to migrate: ${toMigrate.length}`)

  let inserted = 0
  for (const t of toMigrate) {
    const p = t.physical_percent_complete ?? t.percent_complete
    const date = t.status_date ? String(t.status_date).slice(0, 10) : (t.created_at ? String(t.created_at).slice(0, 10) : new Date().toISOString().slice(0, 10))
    const { error } = await sb.from('task_progress_updates').insert({
      project_id: t.project_id,
      task_id: t.id,
      progress_date: date,
      percent_complete: Number(p),
    })
    if (error) console.error('insert err', t.id, error.message)
    else inserted++
  }
  console.log(`Inserted ${inserted} migrated progress rows`)

  // 3. Verify
  const after = await fetchAll('task_progress_updates', 'id')
  console.log(`Total task_progress_updates now: ${after.length}`)
}

main().catch(e => { console.error(e); process.exit(1) })
