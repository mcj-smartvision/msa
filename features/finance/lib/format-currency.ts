/**
 * @file features/finance/lib/format-currency.ts
 * @purpose منطق دامنه — حسابداری، هزینه،overhead و صورت‌وضعیت (format-currency)
 * @safe-to-edit CAREFUL
 * @affects حسابداری، هزینه،overhead و صورت‌وضعیت
 * @depends-on features/project-init/lib/i18n/types
 */

import { isFaLocale } from '@/shared/lib/i18n/pick-messages'
import type { FormLocale } from '@/features/project-init/lib/i18n/types'

/** Format monetary values in Persian Toman (تومان). */
export function formatToman(amount: number, locale: FormLocale = 'fa'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  const usePersian = isFaLocale(locale)
  const formatted = new Intl.NumberFormat(usePersian ? 'fa-IR-u-nu-latn' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(safe)
  return usePersian ? `${formatted} تومان` : `${formatted} Toman`
}

/** Backwards-compatible alias. */
export const formatRial = formatToman