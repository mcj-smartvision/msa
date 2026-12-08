import type { FormLocale } from '@/features/project-init/lib/i18n/types'

export const LOCALE_COOKIE = 'sitepilot_locale'

export function readLocaleCookie(): FormLocale {
  return 'fa'
}

export function writeLocaleCookie(locale: FormLocale) {
  /* no-op: Persian only */
}

export function readStoredLocale(): FormLocale | undefined {
  return 'fa'
}
