import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=')
      return [line.slice(0, index), line.slice(index + 1)]
    })
)

const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
const projectId = process.argv[2] || '023edfc0-6021-4969-a419-b3bdf2ee88fd'

const supabase = createClient(url, key, { auth: { persistSession: false } })

async function main() {
  console.log('Resetting progress data for', projectId)
  const { error: e1 } = await supabase
    .from('task_progress_updates')
    .delete()
    .eq('project_id', projectId)
  if (e1) throw e1
  const { error: e2 } = await supabase
    .from('package_progress_updates')
    .delete()
    .eq('project_id', projectId)
  if (e2 && !/does not exist/i.test(e2.message)) throw e2
  const { error: e3 } = await supabase
    .from('task_progress_plan_batches')
    .delete()
    .eq('project_id', projectId)
  if (e3 && !/does not exist/i.test(e3.message)) throw e3
  const { error: e4 } = await supabase
    .from('project_tasks')
    .update({ percent_complete: 0, physical_percent_complete: 0 })
    .eq('project_id', projectId)
  if (e4) throw e4
  console.log('Done: progress history and stored percents reset to 0.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
