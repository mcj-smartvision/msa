import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { normalizeLocale } from '@/features/project-init/lib/i18n/utils'

export function pickMessages<T>(
  locale: FormLocale | string | undefined,
  catalogs: { fa: T; en?: T; de?: T }
): T {
  return catalogs.fa
}

export function isFaLocale(locale: FormLocale | string | undefined): boolean {
  return true
}
