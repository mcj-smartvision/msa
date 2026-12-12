/**
 * @file shared/lib/monitoring/format.ts
 * @purpose قالب‌بندی پیام تلگرام مانیتورینگ (فارسی، تقویم شمسی، وقت تهران)
 * @safe-to-edit YES
 * @affects مانیتورینگ
 * @depends-on shared/lib/time/tehran
 */

import { toJalaali } from 'jalaali-js'
import { tehranParts } from '@/shared/lib/time/tehran'
import type { AlertSeverity } from './config'
import { SEVERITY_EMOJI, SEVERITY_LABEL } from './config'

export interface AlertPayload {
  severity: AlertSeverity
  source: string
  title: string
  details?: string
  projectId?: string
  link?: string
  dedupeKey: string
}

const PROJECT_NAMES: Record<string, string> = {
  '023edfc0-6021-4969-a419-b3bdf2ee88fd': 'برج اداری نور',
}

function projectName(id?: string): string | null {
  if (!id) return null
  return PROJECT_NAMES[id] ?? null
}

function toJalaaliStr(ms: number): string {
  const p = tehranParts(ms)
  const j = toJalaali(p.gy, p.gm, p.gd)
  const hh = String(p.msOfDay / 3600000 | 0).padStart(2, '0')
  const mm = String((p.msOfDay % 3600000) / 60000 | 0).padStart(2, '0')
  return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')} — ${hh}:${mm}`
}

function maskSensitive(text: string): string {
  // Remove anything that looks like a token/secret/password or email bodies
  return text
    .replace(/(token|secret|password|api[_-]?key)\s*[:=]\s*\S+/gi, '$1: ***')
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/g, 'sb_***')
    .slice(0, 400)
}

export function formatAlertMessage(payload: AlertPayload, extra?: { occurrenceCount?: number; firstSeenAt?: number; durationMin?: number }): string {
  const now = Date.now()
  const emoji = SEVERITY_EMOJI[payload.severity]
  const level = SEVERITY_LABEL[payload.severity]
  const time = toJalaaliStr(now)

  const lines: string[] = []
  lines.push(`${emoji} [${level}] ${escapeHtml(payload.title)}`)

  if (payload.projectId) {
    const pn = projectName(payload.projectId)
    if (pn) lines.push(`پروژه: ${escapeHtml(pn)}`)
  }

  lines.push(`منبع: ${escapeHtml(payload.source)}`)
  lines.push(`زمان: ${time}`)

  if (payload.details) {
    lines.push(`جزئیات: ${escapeHtml(maskSensitive(payload.details))}`)
  }

  if (extra?.occurrenceCount && extra.occurrenceCount > 1) {
    lines.push(`تکرار: ${extra.occurrenceCount} بار`)
  }
  if (extra?.durationMin != null) {
    lines.push(`مدت قطعی: ${extra.durationMin} دقیقه`)
  }
  if (extra?.firstSeenAt) {
    lines.push(`از ساعت: ${toJalaaliStr(extra.firstSeenAt)}`)
  }

  if (payload.link) {
    lines.push(`🔗 ${payload.link}`)
  }

  let msg = lines.join('\n')
  if (msg.length > 1000) {
    msg = msg.slice(0, 997) + '...'
  }
  return msg
}

export function formatRecoveryMessage(payload: AlertPayload, durationMin: number): string {
  const now = Date.now()
  const time = toJalaaliStr(now)
  const lines: string[] = []
  lines.push(`✅ [RESOLVED] ${escapeHtml(payload.title)}`)
  lines.push(`منبع: ${escapeHtml(payload.source)}`)
  lines.push(`زمان: ${time}`)
  lines.push(`مدت قطعی: ${durationMin} دقیقه`)
  if (payload.projectId) {
    const pn = projectName(payload.projectId)
    if (pn) lines.push(`پروژه: ${escapeHtml(pn)}`)
  }
  if (payload.link) lines.push(`🔗 ${payload.link}`)
  let msg = lines.join('\n')
  if (msg.length > 1000) msg = msg.slice(0, 997) + '...'
  return msg
}

export function formatStormMessage(count: number): string {
  return `⚠️ طوفان هشدار: ${count} هشدار در یک دقیقه. تجمیع شدند.`
}

export function formatDailyReport(params: {
  date: string
  overall: string
  criticalCount: number
  warningCount: number
  infoCount: number
  openIssues: number
  noProgressMonths: number
  openIssueDetails?: string[]
}): string {
  const lines: string[] = []
  lines.push(`☀️ گزارش روزانه MSA — ${params.date}`)
  lines.push(`وضعیت کلی: ${params.overall}`)
  lines.push(`${params.criticalCount} خطای بحرانی | ${params.warningCount} هشدار | ${params.infoCount} رویداد اطلاعاتی (۲۴ ساعت گذشته)`)
  lines.push(`بازه‌های بدون پیشرفت: ${params.noProgressMonths}`)
  lines.push(`مشکلات باز: ${params.openIssues}`)
  if (params.openIssueDetails && params.openIssueDetails.length > 0) {
    for (const d of params.openIssueDetails.slice(0, 5)) {
      lines.push(`• ${escapeHtml(d)}`)
    }
  }
  let msg = lines.join('\n')
  if (msg.length > 1000) msg = msg.slice(0, 997) + '...'
  return msg
}

function escapeHtml(v: string): string {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
