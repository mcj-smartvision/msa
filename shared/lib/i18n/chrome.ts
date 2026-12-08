/**
 * @file shared/lib/i18n/chrome.ts
 * @purpose برچسب هدر، سوییچر پروژه، تقویم، آخرین ورود و ضبط صدا
 * @safe-to-edit YES
 * @affects shared layout/chrome components
 * @depends-on features/project-init/lib/i18n/types, shared/lib/i18n/pick-messages
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'


const FA = {
  controlCenter: 'Control Center',
  members: 'اعضا',
  projects: 'پروژه‌ها',
  dashboard: 'داشبورد',
  allProjects: 'همه پروژه‌ها',
  loadingProjects: 'بارگذاری پروژه‌ها',
  project: 'پروژه',
  selectProject: 'انتخاب پروژه',
  calendar: 'تقویم',
  listSep: '، ',
  lastLogin: 'آخرین ورود به سایت',
  lastLoginLoading: 'در حال بارگذاری...',
  lastLoginUnset: 'ثبت نشده',
  signOut: 'خروج',
  voice: {
    noAudio: 'صدایی ضبط نشد. دوباره تلاش کنید.',
    recordFailed: 'ضبط صدا با خطا متوقف شد.',
    micDenied: 'دسترسی به میکروفون ممکن نشد. اجازه میکروفون مرورگر را بررسی کنید.',
    transcribeFailed: 'تبدیل صدا به متن ناموفق بود.',
    noSpeech: 'متنی از صدا تشخیص داده نشد. دوباره تلاش کنید.',
    transcribing: 'در حال تبدیل…',
    voiceInput: 'ضبط صدا',
    stopConvert: 'توقف و تبدیل',
    recording: 'در حال ضبط…',
    appendHint: 'متن به فیلد اضافه می‌شود',
    reviewHint: 'متن استخراج‌شده را بررسی و در صورت نیاز اصلاح کنید:',
    confirmInsert: 'تأیید و درج در متن',
    discard: 'لغو',
  },
}


export type ChromeMessages = typeof FA

/**
 * Header, calendar, logout, project switcher, and voice-to-text labels.
 */
export function getChromeMessages(locale?: FormLocale | string): ChromeMessages {
  return FA
}
