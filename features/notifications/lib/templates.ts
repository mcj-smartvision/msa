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

export function formatTehranDateTime(ms: number = Date.now()): string {
  const p = tehranParts(ms)
  const { jy, jm, jd } = toJalaali(p.gy, p.gm, p.gd)
  const hours = Math.floor(p.msOfDay / 3_600_000)
  const minutes = Math.floor((p.msOfDay % 3_600_000) / 60_000)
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
  ].join('\n')
}

export function loginAdminMessage(actorName: string, actorRole: string, nowMs: number = Date.now()): string {
  return [
    '🔔 <b>ورود یکی از اعضا</b>',
    line('کاربر', actorName),
    line('سمت', actorRole),
    line('زمان', formatTehranDateTime(nowMs) + ' (تهران)'),
  ].join('\n')
}

export function dailyReportMessage(input: {
  projectName: string
  actorName: string
  reportDate?: string
  activityCount: number
  updatedCount: number
}): string {
  const iso = input.reportDate || todayTehranIso()
  return [
    '📋 <b>گزارش روزانهٔ کارگاه ثبت شد</b>',
    line('پروژه', input.projectName),
    line('ثبت‌کننده', input.actorName),
    line('تاریخ', formatJalaliLong(iso)),
    line('فعالیت‌ها', latinDigits(String(input.activityCount))),
    line('به‌روزشده', latinDigits(String(input.updatedCount))),
  ].join('\n')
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
  ].join('\n')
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
  ].join('\n')
}

/** Message body plus an optional link line. Link is never a secret. */
export function withLink(text: string, link?: string | null): string {
  if (!link) return text
  return `${text}\n\n<a href="${link}">مشاهده در سامانه</a>`
}
