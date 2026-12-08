import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { getActiveLocale, liveMessages } from '@/shared/lib/i18n/active-locale'

export function makeLiveCopy<T extends object>(catalogs: { fa: T; en?: T; de?: T }): T {
  return liveMessages((_locale: FormLocale) => catalogs.fa)
}
