import type { FormLocale } from '@/features/project-init/lib/i18n/types'

export interface AppShellMessages {
  reports: string
  newReport: string
  admin: string
  settings: string
  signOut: string
  language: string
  calendar: string
  login: string
  email: string
  username: string
  password: string
  signIn: string
  forgotPassword: string
}

export const APP_SHELL: Record<FormLocale, AppShellMessages> = {
  fa: {
    reports: 'گزارش‌ها',
    newReport: 'گزارش جدید',
    admin: 'مدیریت',
    settings: 'تنظیمات',
    signOut: 'خروج',
    language: 'زبان',
    calendar: 'تقویم',
    login: 'ورود',
    email: 'ایمیل',
    username: 'نام کاربری',
    password: 'رمز عبور',
    signIn: 'ورود',
    forgotPassword: 'فراموشی رمز؟',
  },
}

export const LOCALE_OPTIONS: { value: FormLocale; label: string; short: string }[] = [
  { value: 'fa', label: 'فارسی', short: 'FA' },
]
