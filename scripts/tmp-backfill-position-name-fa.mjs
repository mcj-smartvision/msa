// Temporary: fill positions.name_fa for rows where it is still empty.
// Keeps the English title and only writes the Persian display name.
import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const APPLY = process.argv.includes('--apply')

const POSITION_FA = {
  project_manager: 'مدیر پروژه',
  site_manager: 'مدیر کارگاه',
  site_supervisor: 'سرپرست کارگاه',
  technical_office: 'مدیر دفتر فنی',
  civil_engineer: 'مهندس عمران',
  architect: 'معمار',
  structural_engineer: 'مهندس سازه',
  mep_engineer: 'مهندس MEP',
  hse_officer: 'مسئول ایمنی',
  qa_qc_inspector: 'بازرس کنترل کیفیت',
  surveyor: 'نقشه‌بردار',
  storekeeper: 'انباردار',
  procurement_officer: 'مسئول خرید',
  project_accountant: 'حسابدار پروژه',
  planning_engineer: 'مهندس برنامه‌ریزی',
  document_controller: 'مسئول مستندات',
  foreman: 'سرکارگر',
  contractor: 'پیمانکار',
  subcontractor: 'پیمانکار جزء',
  finance_admin: 'مسئول مالی/اداری',
  equipment_manager: 'مدیر تجهیزات',
  security: 'حراست',
  worker: 'کارگر',
  visitor: 'بازدیدکننده',
}

const env = Object.fromEntries(
  fs
    .readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
    .map((line) => {
      const i = line.indexOf('=')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    })
)
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const { data: rows, error } = await supabase
  .from('positions')
  .select('id,key,title,name_fa')
  .is('name_fa', null)
if (error) throw new Error(error.message)

const pending = rows.filter((row) => POSITION_FA[row.key])
console.log(`empty name_fa: ${rows.length}, translatable: ${pending.length}`)

for (const row of pending) {
  console.log(`${APPLY ? 'SET' : 'DRY'} | ${row.key} | ${row.title} -> ${POSITION_FA[row.key]}`)
  if (!APPLY) continue
  const { error: updateError } = await supabase
    .from('positions')
    .update({ name_fa: POSITION_FA[row.key] })
    .eq('id', row.id)
  if (updateError) throw new Error(`${row.key}: ${updateError.message}`)
}

console.log(APPLY ? 'done' : 'dry run only — pass --apply to write')
