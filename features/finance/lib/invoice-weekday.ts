/**
 * @file features/finance/lib/invoice-weekday.ts
 * @purpose منطق دامنه — حسابداری، هزینه،overhead و صورت‌وضعیت (invoice-weekday)
 * @safe-to-edit CAREFUL
 * @affects حسابداری، هزینه،overhead و صورت‌وضعیت
 * @depends-on nothing
 */

/** Weekday name for an ISO date string (local calendar day). */

const WEEKDAY_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']
export function getInvoiceWeekday(
  isoDate: string | null | undefined
): string {
  if (!isoDate) return '—'
  const d = new Date(isoDate.includes('T') ? isoDate : `${isoDate}T12:00:00`)
  if (Number.isNaN(d.getTime())) return '—'
  const idx = d.getDay()
  return WEEKDAY_FA[idx]
}

export function formatInvoiceNumber(value: number): string {
  return new Intl.NumberFormat('fa-IR-u-nu-latn', {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0)
}
