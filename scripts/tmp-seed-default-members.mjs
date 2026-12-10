// Temporary: create one default login per (project, position) that has no member yet.
// Dry run by default; pass --apply to write.
import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const APPLY = process.argv.includes('--apply')
const PASSWORD = 'Site1234!'
const SLUGS = {
  'برج اداری نور': 'nour',
  vegas: 'vegas',
  'پروژه نمونه': 'sample',
}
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
const url = env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function get(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  })
  const body = await res.text()
  if (!res.ok) throw new Error(`${res.status} ${body.slice(0, 300)}`)
  return JSON.parse(body)
}

const POSITION_EN = {
  project_manager: 'Project Manager', site_manager: 'Site Manager', site_supervisor: 'Site Supervisor',
  technical_office: 'Technical Office Manager', civil_engineer: 'Civil Engineer', architect: 'Architect',
  structural_engineer: 'Structural Engineer', mep_engineer: 'MEP Engineer', hse_officer: 'HSE Officer',
  qa_qc_inspector: 'QA/QC Inspector', surveyor: 'Surveyor', storekeeper: 'Storekeeper',
  procurement_officer: 'Procurement Officer', project_accountant: 'Project Accountant',
  planning_engineer: 'Planning Engineer', document_controller: 'Document Controller',
  foreman: 'Foreman', contractor: 'Contractor', subcontractor: 'Subcontractor',
  finance_admin: 'Finance/Admin Officer', equipment_manager: 'Equipment Manager',
  security: 'Security', worker: 'Worker', visitor: 'Visitor / Temporary Access',
}

const projects = await get('projects?select=id,name,code,is_active&is_active=eq.true')

// Make sure every project has the full canonical list of positions.
if (APPLY) {
  for (const project of projects) {
    const rows = Object.entries(POSITION_EN).map(([key, title]) => ({
      project_id: project.id,
      key,
      title,
      name_en: title,
      name_fa: POSITION_FA[key],
      name_fr: title,
      name_de: title,
      is_active: true,
    }))
    const { error } = await supabase
      .from('positions')
      .upsert(rows, { onConflict: 'project_id,key', ignoreDuplicates: true })
    if (error) throw new Error(`positions ${project.name}: ${error.message}`)
  }
}

const positions = await get(
  'positions?select=id,project_id,key,title,name_fa,is_active&is_active=eq.true'
)
const membersView = await get('v_project_members_with_positions?select=*&is_active=eq.true')
const profiles = await get('profiles?select=id,email&limit=5000')

const profileByEmail = new Map(profiles.map((p) => [p.email.toLowerCase(), p.id]))
const takenKeys = new Set()
for (const m of membersView) {
  for (const p of m.positions ?? []) {
    if (p?.key) takenKeys.add(`${m.project_id}:${p.key}`)
  }
}

const plan = []
for (const project of projects) {
  const slug = SLUGS[project.name] ?? String(project.code ?? project.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const pos = positions.filter((p) => p.project_id === project.id)
  for (const position of pos) {
    const username = `${slug}.${position.key}`
    plan.push({
      project,
      position,
      username,
      email: `${username}@site.local`,
      fullName: `${position.name_fa || POSITION_FA[position.key] || position.title} — ${project.name}`,
      taken: takenKeys.has(`${project.id}:${position.key}`),
    })
  }
}

console.log(`projects=${projects.length} positions=${plan.length}`)
for (const row of plan) {
  console.log(
    `${row.taken ? 'SKIP ' : 'CREATE'} | ${row.project.name} | ${row.position.key} | ${row.username}`
  )
}

if (!APPLY) {
  console.log('\ndry run only — pass --apply to write')
  process.exit(0)
}

const lines = []
for (const row of plan) {
  let userId = profileByEmail.get(row.email)
  let created = false

  if (!userId) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: row.email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: row.fullName },
    })
    if (error && !/already/i.test(error.message)) {
      throw new Error(`createUser ${row.email}: ${error.message}`)
    }
    if (data?.user) {
      userId = data.user.id
      created = true
    }
  }

  if (!userId) {
    // Existing auth user without profile row — look it up page by page.
    let page = 1
    while (!userId) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
      if (error) throw new Error(error.message)
      const found = data.users.find((u) => (u.email ?? '').toLowerCase() === row.email)
      if (found) userId = found.id
      if (data.users.length < 200) break
      page += 1
    }
  }
  if (!userId) throw new Error(`no auth user for ${row.email}`)

  const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: row.fullName },
  })
  if (authError) throw new Error(`updateUser ${row.email}: ${authError.message}`)

  const { error: profileError } = await supabase.from('profiles').upsert(
    {
      id: userId,
      email: row.email,
      full_name: row.fullName,
      is_active: true,
    },
    { onConflict: 'id' }
  )
  if (profileError) throw new Error(`profile ${row.email}: ${profileError.message}`)

  const { data: existingMember } = await supabase
    .from('project_members')
    .select('id')
    .eq('project_id', row.project.id)
    .eq('user_id', userId)
    .maybeSingle()

  let memberId = existingMember?.id
  if (memberId) {
    const { error } = await supabase
      .from('project_members')
      .update({
        email: row.email,
        full_name: row.fullName,
        is_active: true,
        admin_visible_password: PASSWORD,
        password_changed_by_member: true,
      })
      .eq('id', memberId)
    if (error) throw new Error(`member update ${row.email}: ${error.message}`)
  } else {
    const { data, error } = await supabase
      .from('project_members')
      .insert({
        project_id: row.project.id,
        user_id: userId,
        email: row.email,
        full_name: row.fullName,
        phone: null,
        is_active: true,
        admin_visible_password: PASSWORD,
        password_changed_by_member: true,
        invited_at: new Date().toISOString(),
        joined_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (error) throw new Error(`member insert ${row.email}: ${error.message}`)
    memberId = data.id
  }

  await supabase.from('member_positions').delete().eq('project_member_id', memberId)
  const { error: linkError } = await supabase.from('member_positions').insert({
    project_member_id: memberId,
    position_id: row.position.id,
  })
  if (linkError) throw new Error(`member_positions ${row.email}: ${linkError.message}`)

  lines.push(
    `${row.project.name} | ${row.position.name_fa || POSITION_FA[row.position.key] || row.position.title} | ${row.username} | ${PASSWORD} | ${created ? 'new' : 'updated'}`
  )
  console.log('ok', row.username)
}

const report = ['project | role | username | password | state', '--- | --- | --- | --- | ---', ...lines].join('\n')
fs.writeFileSync('scripts/tmp-default-members.txt', `${report}\n`)
console.log(`\ncreated/updated ${lines.length} default members — report: scripts/tmp-default-members.txt`)
