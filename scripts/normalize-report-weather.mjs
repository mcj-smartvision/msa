/**
 * Normalise the stored weather line of daily reports from the old dash format
 * ("وضعیت هوا: - تهران - کمی ابری - 0.44 تا 1.96 درجه") to the dot format used
 * since 2026-10 ("وضعیت هوا: تهران · کمی ابری · 0.44 تا 1.96 درجه").
 *
 *   node scripts/normalize-report-weather.mjs            # dry run (default)
 *   node scripts/normalize-report-weather.mjs --apply    # write changes
 *
 * Only the leading weather segment of the first line is rewritten; anything the
 * reporter typed after the temperature is left exactly as it was.
 */

import fs from 'node:fs'

const APPLY = process.argv.includes('--apply')

const env = Object.fromEntries(
  fs
    .readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const i = line.indexOf('=')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
    })
)

const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing in .env.local')
  process.exit(1)
}

async function request(path, init = {}, attempts = 4) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fetch(`${url}${path}`, {
        ...init,
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      })
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
    }
  }
  throw lastError
}

const WEATHER = /^وضعیت هوا:\s*-\s*([^-]+?)\s*-\s*([^-]+?)\s*-\s*([^-\n]*?(?:درجه|°C?))/u

function normalise(text) {
  if (!text) return null
  const newline = text.indexOf('\n')
  const first = newline === -1 ? text : text.slice(0, newline)
  const match = first.match(WEATHER)
  if (!match) return null
  const [, place, sky, temperature] = match
  if (!temperature.includes('درجه') && !temperature.includes('°')) return null
  const rebuilt = first.replace(WEATHER, `وضعیت هوا: ${place.trim()} · ${sky.trim()} · ${temperature.trim()}`)
  const rest = newline === -1 ? '' : text.slice(newline)
  return rebuilt + rest
}

const list = await request('/rest/v1/daily_reports?select=id,report_date,raw_text&raw_text=like.*وضعیت*&limit=2000')
if (!list.ok) {
  console.error(`read failed: HTTP ${list.status} ${await list.text()}`)
  process.exit(1)
}

const rows = await list.json()
const changes = []
for (const row of rows) {
  const next = normalise(row.raw_text)
  if (next && next !== row.raw_text) changes.push({ ...row, next })
}

console.log(`daily reports scanned: ${rows.length}`)
console.log(`rows needing normalisation: ${changes.length}${APPLY ? '' : ' (dry run — pass --apply to write)'}`)
for (const change of changes.slice(0, 8)) {
  console.log(`\n${change.report_date} ${change.id}`)
  console.log(`  old: ${change.raw_text.split('\n')[0]}`)
  console.log(`  new: ${change.next.split('\n')[0]}`)
}

if (!APPLY || changes.length === 0) process.exit(0)

let updated = 0
for (const change of changes) {
  const res = await request(`/rest/v1/daily_reports?id=eq.${change.id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ raw_text: change.next }),
  })
  if (res.ok) updated += 1
  else console.error(`failed ${change.id}: HTTP ${res.status} ${await res.text()}`)
}
console.log(`\nupdated rows: ${updated}/${changes.length}`)
