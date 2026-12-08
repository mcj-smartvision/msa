'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { APP_SHELL } from '@/shared/lib/i18n/app-shell'
import { setActiveLocale } from '@/shared/lib/i18n/active-locale'
import type { FormLocale } from '@/features/project-init/lib/i18n/types'

interface LocaleContextValue {
  locale: FormLocale
  dir: 'ltr' | 'rtl'
  setLocale: (locale: FormLocale) => void
  app: (typeof APP_SHELL)[FormLocale]
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

export function LocaleProvider({
  children,
}: {
  children: ReactNode
  initialLocale?: string
}) {
  const locale: FormLocale = 'fa'
  const dir = 'rtl' as const
  setActiveLocale(locale)

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dir,
      setLocale: () => {},
      app: APP_SHELL[locale],
    }),
    [locale, dir]
  )

  return (
    <LocaleContext.Provider value={value}>
      <div lang={locale} dir={dir} className="contents">
        {children}
      </div>
    </LocaleContext.Provider>
  )
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) {
    throw new Error('useLocale must be used within LocaleProvider')
  }
  return ctx
}

export function useLocaleSafe() {
  const ctx = useContext(LocaleContext)
  if (ctx) return ctx
  const locale: FormLocale = 'fa'
  return {
    locale,
    dir: 'rtl' as const,
    setLocale: () => {},
    app: APP_SHELL[locale],
  }
}

export { LOCALE_COOKIE } from '@/shared/lib/i18n/locale-cookie'
