/**
 * @file features/notifications/lib/templates.ts
 * @purpose قالب پیام‌های کوتاه فارسی برای تلگرام
 * @safe-to-edit YES
 * @affects اعلان‌های تلگرام
 * @depends-on shared/lib/time/jalali-month, shared/lib/time/tehran, features/notifications/lib/telegram
 */

import { toJalaali } from 'jalaali-js'
import { formatJalaliLong, latinDigits, PERSIAN_MONTHS } from '@/shared/lib/time/jalali-month'
import { tehranParts, todayTehranIso } from '@/shared/lib/time/tehran'
import { escapeTelegramHtml } from '@/features/notifications/lib/telegram'

const NL = String.fromCharCode(10)

/** Base URL used in message links (no secret). */
export function appBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')
  const vercel = process.env.VERCEL_URL?.trim()
  if (vercel) return `https://${vercel}`.replace(/\/+$/, '')
  return 'http://localhost:3000'
}

export function reportLink(projectId: string, isoDate: string): string {
  return `${appBaseUrl()}/site-ops/reports/daily?projectId=${encodeURIComponent(projectId)}&date=${encodeURIComponent(isoDate)}`
}

export function formatTehranTime(nowMs: number = Date.now()): string {
  const p = tehranParts(nowMs)
  const hours = Math.floor(p.msOfDay / 3600000)
  const minutes = Math.floor((p.msOfDay % 3600000) / 60000)
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function formatTehranDateTime(ms: number = Date.now()): string {
  const p = tehranParts(ms)
  const { jy, jm, jd } = toJalaali(p.gy, p.gm, p.gd)
  const hours = Math.floor(p.msOfDay / 3600000)
  const minutes = Math.floor((p.msOfDay % 3600000) / 60000)
  return `${jd} ${PERSIAN_MONTHS[jm - 1]} ${jy}، ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function line(label: string, value: string): string {
  return `<b>${escapeTelegramHtml(label)}:</b> ${escapeTelegramHtml(value)}`
}

export function loginMessage(nowMs: number = Date.now()): string {
  return [
    '🔐 <b>ورود جدید به حساب شما</b>',
    line('زمان', formatTehranDateTime(nowMs) + ' (تهران)'),
    '',
    'اگر این ورود شما نبود، رمز عبور خود را تغییر دهید.',
  ].join(NL)
}

export function loginAdminMessage(actorName: string, actorRole: string, nowMs: number = Date.now()): string {
  return [
    '🔔 <b>ورود یکی از اعضا</b>',
    line('کاربر', actorName),
    line('سمت', actorRole),
    line('زمان', formatTehranDateTime(nowMs) + ' (تهران)'),
  ].join(NL)
}

export type RichDailyActivityLine = {
  wbs?: string | null
  name: string
  prevPercent: number | null
  newPercent: number
  planStatusLine?: string | null
  isBehindOrCritical?: boolean
}

const DAILY_REPORT_MAX_CHARS = 3500
const DAILY_REPORT_MAX_DETAILS = 8
const DAILY_REPORT_NOTE_MAX = 200

function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const n = Number(value)
  const text = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
  return `${latinDigits(text)}٪`
}

function formatDelta(delta: number): string {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : ''
  const abs = Math.round(Math.abs(delta) * 100) / 100
  const text = Number.isInteger(abs) ? String(abs) : String(abs)
  return `${sign}${latinDigits(text)}٪`
}

function truncateNote(value: string): string {
  const clean = value.trim().replace(/\s+/g, ' ')
  if (clean.length <= DAILY_REPORT_NOTE_MAX) return clean
  return `${clean.slice(0, DAILY_REPORT_NOTE_MAX - 1)}…`
}

function renderActivityLine(activity: RichDailyActivityLine): string {
  const delta = activity.prevPercent == null ? null : activity.newPercent - activity.prevPercent
  const title = activity.wbs?.trim()
    ? `${activity.wbs.trim()} — ${activity.name}`
    : activity.name
  const deltaText = delta == null ? '' : `  (امروز ${formatDelta(delta)})`
  const lines = [
    `▫️ ${escapeTelegramHtml(title)}`,
    `   ${formatPercent(activity.prevPercent)} ← ${formatPercent(activity.newPercent)}${deltaText}`,
  ]
  if (activity.planStatusLine?.trim()) {
    lines.push(`   ${escapeTelegramHtml(activity.planStatusLine.trim())}`)
  }
  return lines.join(NL)
}

export function dailyReportMessage(input: {
  projectName: string
  actorName: string
  reportDate?: string
  activityCount: number
  updatedCount: number
  activities?: RichDailyActivityLine[]
  totalActivityCount?: number
  projectPercent?: number | null
  prevProjectPercent?: number | null
  note?: string | null
  photoCount?: number | null
  editedAtTime?: string | null
}): string {
  const iso = input.reportDate || todayTehranIso()
  const activities = input.activities ?? []
  const totalCount = input.totalActivityCount ?? input.activityCount
  const updatedCount = input.updatedCount
  const sorted = [...activities].sort((a, b) => {
    if (Boolean(a.isBehindOrCritical) !== Boolean(b.isBehindOrCritical)) {
      return a.isBehindOrCritical ? -1 : 1
    }
    const deltaA = a.prevPercent == null ? 0 : Math.abs(a.newPercent - a.prevPercent)
    const deltaB = b.prevPercent == null ? 0 : Math.abs(b.newPercent - b.prevPercent)
    return deltaB - deltaA
  })

  const build = (detailLimit: number, noteText: string): string => {
    const shown = sorted.slice(0, detailLimit)
    const lines: string[] = []
    if (input.editedAtTime?.trim()) {
      lines.push(`✏️ به‌روزشده ساعت ${escapeTelegramHtml(input.editedAtTime.trim())}`)
    }
    lines.push(
      '📋 <b>گزارش روزانه کارگاه</b>',
      line('پروژه', input.projectName),
      line('ثبت‌کننده', input.actorName),
      `📅 ${escapeTelegramHtml(formatJalaliLong(iso))}`,
      '',
      `<b>فعالیت‌های به‌روزشده (${latinDigits(String(updatedCount))} از ${latinDigits(String(totalCount))}):</b>`,
    )
    for (const activity of shown) lines.push(renderActivityLine(activity))
    if (sorted.length > shown.length) {
      lines.push(`و ${latinDigits(String(sorted.length - shown.length))} فعالیت دیگر به‌روز شد (جزئیات در لینک).`)
    }
    lines.push('')
    if (input.projectPercent != null && Number.isFinite(Number(input.projectPercent))) {
      lines.push(
        input.prevProjectPercent != null && Number.isFinite(Number(input.prevProjectPercent))
          ? `📊 <b>پیشرفت کل پروژه:</b> ${formatPercent(Number(input.projectPercent))} (دیروز ${formatPercent(Number(input.prevProjectPercent))})`
          : `📊 <b>پیشرفت کل پروژه:</b> ${formatPercent(Number(input.projectPercent))}`,
      )
    }
    if (noteText) lines.push(`📝 <b>یادداشت:</b> ${escapeTelegramHtml(noteText)}`)
    if (input.photoCount && input.photoCount > 0) {
      lines.push(`🖼 ${latinDigits(String(input.photoCount))} عکس پیوست`)
    }
    return lines.join(NL)
  }

  let noteText = input.note?.trim() ? truncateNote(input.note) : ''
  let detailLimit = Math.min(DAILY_REPORT_MAX_DETAILS, sorted.length)
  let text = build(detailLimit, noteText)
  while (text.length > DAILY_REPORT_MAX_CHARS && noteText.length > 40) {
    noteText = noteText.slice(0, -20)
    text = build(detailLimit, noteText)
  }
  while (text.length > DAILY_REPORT_MAX_CHARS && detailLimit > 0) {
    detailLimit -= 1
    text = build(detailLimit, noteText)
  }
  if (text.length > DAILY_REPORT_MAX_CHARS) text = text.slice(0, DAILY_REPORT_MAX_CHARS)
  return text
}

export function purchaseRequestMessage(input: {
  projectName: string
  actorName: string
  summary: string
}): string {
  return [
    '🛒 <b>درخواست خرید جدید</b>',
    line('پروژه', input.projectName),
    line('ثبت‌کننده', input.actorName),
    line('خلاصه', input.summary),
  ].join(NL)
}

export function safetyReportMessage(input: {
  projectName: string
  actorName: string
  summary: string
}): string {
  return [
    '🦺 <b>گزارش ایمنی جدید</b>',
    line('پروژه', input.projectName),
    line('ثبت‌کننده', input.actorName),
    line('خلاصه', input.summary),
  ].join(NL)
}

/** Message body plus an optional link line. Link is never a secret. */
export function withLink(text: string, link?: string | null): string {
  if (!link) return text
  return `${text}${NL}${NL}<a href="${link}">مشاهده در سامانه</a>`
}
