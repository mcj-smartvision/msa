#!/usr/bin/env node
/**
 * Register the Telegram webhook with the secret token.
 *
 * Usage:
 *   node scripts/telegram-set-webhook.mjs
 *   node scripts/telegram-set-webhook.mjs https://your-domain.com
 *
 * Reads TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET from the environment,
 * then falls back to .env.local in the project root. Tokens are never printed.
 */

import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnvLocal() {
  const file = resolve(process.cwd(), '.env.local')
  if (!existsSync(file)) return
  const text = readFileSync(file, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!match) continue
    const key = match[1]
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = value
  }
}

loadEnvLocal()

const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()
const base = (process.argv[2] || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '')
const url = `${base}/api/telegram/webhook`

if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is not set.')
  process.exit(1)
}
if (!secret) {
  console.error('TELEGRAM_WEBHOOK_SECRET is not set.')
  process.exit(1)
}

const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url,
    secret_token: secret,
    allowed_updates: ['message', 'callback_query'],
  }),
})

const body = await res.json().catch(() => ({}))
if (!res.ok || body.ok !== true) {
  console.error('setWebhook failed:', body.description || `HTTP ${res.status}`)
  process.exit(1)
}

console.log('Webhook registered:', url)

const info = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`).then((r) => r.json())
console.log('Webhook info:', JSON.stringify(info.result ?? {}, null, 2))
