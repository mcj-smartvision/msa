/**
 * @file shared/lib/monitoring/format-fa.ts
 * @purpose نمایش شمسی/تهران و متن‌های فارسی مرکز پایش
 * @safe-to-edit YES
 * @affects مانیتورینگ
 * @depends-on shared/lib/time/tehran
 */

import { toJalaali } from 'jalaali-js'
import { tehranParts } from '@/shared/lib/time/tehran'

export function faDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return '—'
  const p = tehranParts(ms)
  const j = toJalaali(p.gy, p.gm, p.gd)
  const hh = String((p.msOfDay / 3600000) | 0).padStart(2, '0')
  const mm = String(((p.msOfDay % 3600000) / 60000) | 0).padStart(2, '0')
  return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')} — ${hh}:${mm}`
}

export function faRelative(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return '—'
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000))
  if (diffMin < 1) return 'همین الان'
  if (diffMin < 60) return `${diffMin} دقیقه پیش`
  const h = Math.floor(diffMin / 60)
  if (h < 24) return `${h} ساعت پیش`
  const d = Math.floor(h / 24)
  return `${d} روز پیش`
}

export function faDurationMinutes(startIso: string, endIso: string | null): string {
  if (!endIso) return '—'
  const ms = Date.parse(endIso) - Date.parse(startIso)
  if (isNaN(ms) || ms < 0) return '—'
  const min = Math.floor(ms / 60000)
  if (min < 60) return `${min} دقیقه`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} ساعت و ${min % 60} دقیقه`
  return `${Math.floor(h / 24)} روز و ${h % 24} ساعت`
}

export const SEVERITY_FA: Record<string, { emoji: string; label: string }> = {
  critical: { emoji: '🔴', label: 'بحرانی' },
  warning: { emoji: '🟠', label: 'هشدار' },
  info: { emoji: '🔵', label: 'اطلاعاتی' },
}

export function faNumber(value: number): string {
  return new Intl.NumberFormat('fa-IR').format(value)
}
