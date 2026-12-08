/**
 * @file features/manager/lib/i18n/nav-copy.ts
 * @purpose برچسب‌های منوی سایدبار مدیر — FA / EN / DE
 * @safe-to-edit YES
 * @affects features/manager/lib/manager-nav
 * @depends-on shared/lib/i18n/pick-messages, features/project-init/lib/i18n/types
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'


const FA = {
  home: 'خانه',
  alerts: 'همهٔ هشدارها',
  estimate: 'برآورد و کنترل هزینه',
  inbox: 'کارتابل من',
  schedule: 'برنامه و پیشرفت',
  site: 'اجرای کارگاه',
  quality: 'کیفیت و ایمنی',
  finance: 'مالی و هزینه‌ها',
  contracts: 'قراردادها و پیمانکاران',
  reports: 'گزارش‌ها',
  background: 'بک‌گراند محاسبات',
  store: 'جدول داده‌ها (Store)',
  scheduleIntel: 'تحلیل زمان‌بندی و مسیر بحرانی',
  evm: 'شاخص‌های ارزش کسب‌شده (EVM)',
  workshopSchedule: 'برنامهٔ زمان‌بندی کارگاه',
  hrGate: 'منابع انسانی و تردد',
  warehouse: 'انبار و مصالح',
  qcNcr: 'کنترل کیفیت و NCR',
  hseCctv: 'HSE و نظارت تصویری',
  actualCosts: 'هزینه‌های واقعی پروژه',
  employerInvoices: 'صورت‌وضعیت‌های کارفرما',
  unavailableMachines: 'ماشین‌آلات و تجهیزات (ماژول آن هنوز در سامانه ساخته نشده است)',
  unavailableClaims: 'دعاوی و مکاتبات قراردادی (ماژول آن هنوز در سامانه ساخته نشده است)',
  missingAccess: (label: string) => `${label} (دسترسی این نقش تعریف نشده است)`,
  missingScheduleIntel: 'تحلیل زمان‌بندی',
  missingEvm: 'شاخص‌های EVM',
  missingWorkshopSchedule: 'برنامهٔ زمان‌بندی دفتر فنی',
  missingHrGate: 'منابع انسانی و تردد',
  missingWarehouse: 'انبار و مصالح',
  missingQc: 'کنترل کیفیت و NCR',
  missingHse: 'HSE و نظارت تصویری',
  missingActualCosts: 'هزینه‌های واقعی پروژه',
  missingInvoices: 'صورت‌وضعیت‌های کارفرما',
  systemAdminRole: 'مدیر سامانه',
}


export type ManagerNavCopy = typeof FA

export function getManagerNavCopy(locale: FormLocale | string): ManagerNavCopy {
  return pickMessages(locale, { fa: FA })
}
