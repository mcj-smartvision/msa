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
  const tasks = await fetchAll('project_tasks', 'id,project_id,name,wbs_code,physical_percent_complete,percent_complete,quantity,unit_price,baseline_start,baseline_finish,parent_id,is_summary,subcontractor_id,cost,status_date,created_at')
  const packages = await fetchAll('workshop_packages', 'id,project_id,name,wbs_code,project_task_id,parent_package_id,subcontractor_id,created_at')
  const updates = await fetchAll('task_progress_updates', 'id,project_id,task_id,progress_date,percent_complete,created_at')

  console.log('=== Counts ===')
  console.log('project_tasks:', tasks.length)
  console.log('workshop_packages:', packages.length)
  console.log('task_progress_updates:', updates.length)

  // 1. Tasks with stored percent but no progress updates
  const taskIdsWithUpdates = new Set(updates.map(u => u.task_id))
  const tasksWithStoredPct = tasks.filter(t => {
    const p = t.physical_percent_complete ?? t.percent_complete
    return p !== null && p !== undefined && Number(p) > 0
  })
  const tasksNeedingMigration = tasksWithStoredPct.filter(t => !taskIdsWithUpdates.has(t.id))
  console.log('\n=== 1. Tasks with stored percent>0 but NO task_progress_updates (need migration) ===')
  console.log('count:', tasksNeedingMigration.length)
  tasksNeedingMigration.slice(0, 50).forEach(t => {
    const p = t.physical_percent_complete ?? t.percent_complete
    console.log(`  task ${t.id} | project ${t.project_id} | wbs ${t.wbs_code} | pct ${p} | ${t.name}`)
  })
  if (tasksNeedingMigration.length > 50) console.log(`  ... and ${tasksNeedingMigration.length - 50} more`)

  // 2. Tasks with stored percent=0 or null but have updates? (info)
  const tasksWithZeroStored = tasks.filter(t => {
    const p = t.physical_percent_complete ?? t.percent_complete
    return p === 0 || p === null || p === undefined
  })
  console.log('\n=== 2. Tasks with stored percent 0/null ===')
  console.log('count:', tasksWithZeroStored.length)

  // 3. Conflicting updates: same task+date with different percent
  const byTaskDate = new Map()
  for (const u of updates) {
    const key = `${u.task_id}|${u.progress_date}`
    if (!byTaskDate.has(key)) byTaskDate.set(key, [])
    byTaskDate.get(key).push(u)
  }
  const conflicts = [...byTaskDate.entries()].filter(([, v]) => {
    const pcts = new Set(v.map(x => Number(x.percent_complete)))
    return pcts.size > 1
  })
  console.log('\n=== 3. Conflicting progress updates (same task+date, different percent) ===')
  console.log('count:', conflicts.length)
  conflicts.slice(0, 50).forEach(([key, v]) => {
    console.log(`  ${key}: ${v.map(x => `${x.percent_complete}% (${x.id})`).join(' vs ')}`)
  })

  // 4. Duplicate updates same task+date+percent (redundant)
  const dupes = [...byTaskDate.entries()].filter(([, v]) => v.length > 1 && new Set(v.map(x=>Number(x.percent_complete))).size === 1)
  console.log('\n=== 4. Duplicate identical updates (same task+date+percent) ===')
  console.log('count:', dupes.length)

  // 5. Overlap: workshop_packages with project_task_id
  const packagesLinked = packages.filter(p => p.project_task_id)
  console.log('\n=== 5. workshop_packages linked to project_tasks (overlap) ===')
  console.log('count:', packagesLinked.length)
  packagesLinked.slice(0, 50).forEach(p => {
    const task = tasks.find(t => t.id === p.project_task_id)
    console.log(`  package ${p.id} -> task ${p.project_task_id} | ${p.name} | task name: ${task?.name} | task pct: ${task?.physical_percent_complete ?? task?.percent_complete}`)
  })

  // 6. Packages with stored percent
  const pkgsWithPct = packages.filter(p => (p.physical_percent_complete ?? p.percent_complete) !== null)
  console.log('\n=== 6. workshop_packages with stored percent ===')
  console.log('count:', pkgsWithPct.length)
  pkgsWithPct.slice(0, 50).forEach(p => {
    console.log(`  pkg ${p.id} | project ${p.project_id} | pct ${p.physical_percent_complete ?? p.percent_complete} | ${p.name}`)
  })

  // 7. Tasks whose stored percent differs from latest update percent
  const latestByTask = new Map()
  for (const u of updates) {
    const prev = latestByTask.get(u.task_id)
    if (!prev || new Date(u.progress_date) > new Date(prev.progress_date) || (u.progress_date === prev.progress_date && new Date(u.created_at) > new Date(prev.created_at))) {
      latestByTask.set(u.task_id, u)
    }
  }
  const mismatches = tasks.filter(t => {
    const stored = t.physical_percent_complete ?? t.percent_complete
    const upd = latestByTask.get(t.id)
    if (stored === null || stored === undefined || !upd) return false
    return Number(stored) !== Number(upd.percent_complete)
  })
  console.log('\n=== 7. Tasks where stored percent != latest progress update percent ===')
  console.log('count:', mismatches.length)
  mismatches.slice(0, 50).forEach(t => {
    const stored = t.physical_percent_complete ?? t.percent_complete
    const upd = latestByTask.get(t.id)
    console.log(`  task ${t.id} | stored ${stored}% | latest update ${upd.percent_complete}% (${upd.progress_date}) | ${t.name}`)
  })

  // 8. Tasks with cost vs quantity*unit_price mismatch (budget overlap info)
  const costMismatch = tasks.filter(t => {
    if (t.cost === null || t.cost === undefined) return false
    if (t.quantity === null || t.unit_price === null) return false
    const calc = Number(t.quantity) * Number(t.unit_price)
    return Math.abs(Number(t.cost) - calc) > 0.01
  })
  console.log('\n=== 8. Tasks where cost != quantity*unit_price ===')
  console.log('count:', costMismatch.length)
  costMismatch.slice(0, 20).forEach(t => {
    console.log(`  task ${t.id} | cost ${t.cost} | qty*price ${Number(t.quantity)*Number(t.unit_price)} | ${t.name}`)
  })

  // summary
  console.log('\n=== SUMMARY ===')
  console.log('tasks needing migration (stored pct>0, no update):', tasksNeedingMigration.length)
  console.log('conflicting updates:', conflicts.length)
  console.log('duplicate identical updates:', dupes.length)
  console.log('packages linked to tasks:', packagesLinked.length)
  console.log('packages with stored pct:', pkgsWithPct.length)
  console.log('stored vs latest mismatch:', mismatches.length)
  console.log('cost vs qty*price mismatch:', costMismatch.length)
}

main().catch(e => { console.error(e); process.exit(1) })
