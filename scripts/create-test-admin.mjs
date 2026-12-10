import { readFileSync } from 'fs'
import { resolve } from 'path'
import { createClient } from '@supabase/supabase-js'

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
const svc = env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !svc) { console.log('MISSING env'); process.exit(1) }

const client = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } })

const email = 'test-admin-perf@site.local'
const password = 'TestAdmin123!'

// Delete if exists (cleanup previous run)
const { data: existing } = await client.auth.admin.listUsers()
const prev = existing?.users?.find(u => u.email === email)
if (prev) {
  await client.auth.admin.deleteUser(prev.id)
  console.log('deleted previous test user', prev.id)
}

const { data, error } = await client.auth.admin.createUser({
  email, password, email_confirm: true,
  user_metadata: { full_name: 'Test Admin Perf' },
})
if (error) { console.log('createUser FAIL:', error.message); process.exit(1) }
const userId = data.user.id
console.log('createUser OK:', userId)

// Wait a moment for profile trigger
await new Promise(r => setTimeout(r, 1500))

// Grant system_admin role
const { data: role } = await client.from('system_roles').select('id').eq('key', 'system_admin').single()
if (!role?.id) { console.log('system_admin role not found'); process.exit(1) }

const { error: grantErr } = await client.from('user_system_roles').insert({
  user_id: userId,
  system_role_id: role.id,
})
if (grantErr) { console.log('grant FAIL:', grantErr.message); process.exit(1) }
console.log('granted system_admin role')

// Verify
const { data: verify } = await client.from('user_system_roles').select('system_role:system_roles(key,is_active)').eq('user_id', userId)
console.log('verify:', JSON.stringify(verify))

console.log('\n=== TEST ADMIN CREDENTIALS ===')
console.log('email:', email)
console.log('password:', password)
console.log('userId:', userId)
console.log('=============================')
