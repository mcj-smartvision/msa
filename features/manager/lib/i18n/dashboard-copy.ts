/**
 * @file features/manager/lib/i18n/dashboard-copy.ts
 * @purpose برچسب‌های شِل داشبورد مدیر — FA / EN / DE
 * @safe-to-edit YES
 * @affects features/manager/config MANAGER_DASHBOARD_COPY
 * @depends-on shared/lib/i18n/active-locale, shared/lib/i18n/pick-messages
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { getActiveLocale, liveMessages } from '@/shared/lib/i18n/active-locale'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'


const FA = {
  loadFailed: 'بارگذاری داشبورد ناموفق بود',
  modulesNav: 'منوی ماژول‌ها',
  helpAndTour: 'راهنما و تور سیستم',
  helpBadge: 'تعاملی',
  helpHint: 'تور 5 مرحله‌ای، اصطلاحات و میانبرها',
  controlCenter: 'Control Center',
  settings: 'تنظیمات',
  notifications: 'اعلان‌ها',
  notificationsCount: (count: string) => `اعلان‌ها، ${count} مورد`,
  notificationsEmpty: 'اعلان تازه‌ای نیست.',
  changeRequest: 'درخواست تغییر',
  awaitingYou: 'منتظر تأیید شما',
  criticalAlert: (domain: string) => `هشدار بحرانی · ${domain}`,
  allAlertsTitle: 'همهٔ هشدارهای فعال',
  backToDashboard: 'بازگشت به داشبورد',
  alertFilters: 'فیلتر هشدارها',
  allWithCount: (n: string) => `همه (${n})`,
  criticalWithCount: (n: string) => `بحرانی (${n})`,
  warningWithCount: (n: string) => `ریسک متوسط (${n})`,
  allDomains: 'همهٔ حوزه‌ها',
  noFilterMatch: 'هشداری با این فیلتر وجود ندارد.',
  expandMenu: 'باز کردن منو',
  collapseMenu: 'جمع کردن منو',
  closeMenu: 'بستن منو',
  openModules: 'باز کردن منوی ماژول‌ها',
  pickProject: 'انتخاب پروژه',
  pickProjectPlaceholder: 'انتخاب پروژه…',
  commandRoom: (name: string) => `اتاق فرمان ${name}`,
  startTour: 'شروع تور',
  startTourTitle: 'یک تور کوتاه 5 مرحله‌ای از بخش‌های اصلی',
  periodGroup: 'بازهٔ زمانی',
  syncAria: 'همگام‌سازی داده‌ها',
  syncLast: (when: string) => `آخرین همگام‌سازی: ${when}`,
  syncRelative: (when: string) => `همگام‌سازی ${when}`,
  syncIdle: 'همگام‌سازی',
  loading: 'در حال بارگذاری…',
  helpCenter: 'مرکز راهنما',
  helpTitle: 'راهنما',
  retry: 'تلاش دوباره',
  storeTitle: 'جدول داده‌ها (Store)',
  storeHint:
    'همین جدول منبع مشترک پیشرفت فعالیت‌هاست. عددها را می‌توانید جستجو کنید یا با JSON و CSV دانلود کنید.',
  contractEnd: (date: string) => `پایان قراردادی ${date} · `,
  today: (date: string) => `امروز ${date}`,
  sCurveTitle: 'منحنی S پیشرفت پروژه',
  sCurveHint:
    'خط برنامه (PV)، پیشرفت واقعی ثبت‌شده و ارزش کسب‌شده (EV) به درصد تجمعی، از اولین گزارش ثبت‌شدهٔ پیشرفت تا امروز. نقطهٔ «امروز» دقیقاً همان مقادیر کارت‌های بالای صفحه است.',
  periodToday: 'امروز',
  periodWeek: 'هفتهٔ جاری',
  periodMonth: 'ماه جاری',
}


export type ManagerDashboardCopy = typeof FA

export function getManagerDashboardCopy(locale?: FormLocale): ManagerDashboardCopy {
  return pickMessages(locale ?? getActiveLocale(), { fa: FA })
}

/** Drop-in live catalog — follows LocaleProvider. */
export const MANAGER_DASHBOARD_COPY = liveMessages(getManagerDashboardCopy)
