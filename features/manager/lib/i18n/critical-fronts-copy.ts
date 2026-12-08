/**
 * @file features/manager/lib/i18n/critical-fronts-copy.ts
 * @purpose Localized copy for critical-fronts CPM gaps and suggested actions
 * @safe-to-edit YES
 * @affects critical-fronts
 * @depends-on features/project-init/lib/i18n/types, shared/lib/i18n/pick-messages
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'


const FA = {
  depsTable: 'جدول روابط پیش‌نیازی',
  depsTableDetail: 'جدول task_dependencies در دیتابیس خوانده نشد؛ بدون آن شبکهٔ CPM ساخته نمی‌شود.',
  depsMissing: 'روابط پیش‌نیازی فعالیت‌ها',
  depsMissingDetail:
    'هیچ رابطهٔ پیش‌نیازی (FS/SS/FF/SF) برای فعالیت‌ها ثبت نشده؛ آن‌ها را در برنامهٔ زمان‌بندی (یا فایل MSP) وارد کنید.',
  cpmRun: 'اجرای محاسبهٔ CPM',
  cpmRunDetail:
    'Total Float هیچ فعالیتی محاسبه نشده؛ پس از ثبت روابط، محاسبهٔ CPM برنامه را اجرا کنید.',
  cpmIncomplete:
    'برنامهٔ CPM کامل نیست؛ مسیر بحرانی و Total Float قابل تعیین نیست و فهرست فقط بر اساس تأخیر نسبت به baseline است.',
  addCrew: 'افزایش اکیپ',
  resequence: 'تغییر توالی',
  materialSupply: 'تأمین مصالح',
  contractorReview: 'بررسی پیمانکار',
  crewBehind: (pct: string, plan: string, gap: string, remaining: string) =>
    `پیشرفت ${pct}٪ در برابر برنامهٔ ${plan}٪ (${gap} واحد درصد عقب)؛ ${remaining}٪ کار باقی است.`,
  crewDelayOnly: (delay: string, remaining: string) =>
    `پیشرفت از برنامه عقب نیست، اما ${delay} روز تأخیر نسبت به پایان مبنا دارد؛ ${remaining}٪ کار باقی است.`,
  reseqSuccessors: (n: string) =>
    `${n} فعالیت پس‌نیاز منتظر این فعالیت‌اند؛ هم‌پوشانی (fast-track) یا شکستن فعالیت بررسی شود.`,
  reseqNoSuccessors: 'پس‌نیازی در شبکه ندارد؛ تغییر توالی اثر مستقیمی بر مسیر بحرانی ندارد.',
  reseqNoNetwork:
    'روابط پیش‌نیازی ثبت نشده؛ اثر تغییر توالی بر مسیر بحرانی قابل سنجش نیست (پیش‌نویس با این هشدار ساخته می‌شود).',
  materialCause: (label: string) => `علت ثبت‌شده: ${label}`,
  materialNone: 'مانع مصالحی برای این فعالیت ثبت نشده؛ آمادگی مصالح باقی‌ماندهٔ کار بررسی شود.',
  contractorDelay: (name: string, delay: string) =>
    `پیمانکار «${name}»؛ ${delay} روز تأخیر — ظرفیت، منابع و تعهدات قراردادی بررسی شود.`,
  contractorNone: 'پیمانکاری به این فعالیت تخصیص داده نشده؛ ابتدا مسئول اجرا مشخص شود.',
}

export function getCriticalFrontsCopy(locale: FormLocale) {
  return pickMessages(locale, { fa: FA })
}
