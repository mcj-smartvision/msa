/**
 * @file shared/lib/i18n/site-ops.ts
 * @purpose تنظیمات و برچسب‌ها — زیرساخت مشترک سامانه (site-ops)
 * @safe-to-edit YES
 * @affects زیرساخت مشترک سامانه
 * @depends-on features/project-init/lib/i18n/types
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'


const FA = {
  brand: 'MSA — عملیات کارگاه',
  tagline: 'یکپارچگی قبل از هوشمندی.',
  subtitle: 'فاز 1 فقط آمادگی کنترل را می‌سنجد. لایه 2 کنترل روزانه کارگاه را اجرا می‌کند.',
  subtitleFaNote: '',
  overview: 'نمای کلی',
  creRuns: 'اجراهای CRE',
  dailyPlans: 'برنامه روزانه',
  dailyReport: 'گزارش روزانه',
  importCre: 'ورود خروجی CRE',
  newDailyPlan: 'برنامه روزانه جدید',
  gate: 'گیت',
  score: 'امتیاز',
  blockers: 'مسدودکننده‌ها',
  forecast: 'پیش‌بینی',
  promoteReady: 'ارتقا وظایف READY',
  forcePromote: 'ارتقای اجباری (با ممیزی)',
  forceReason: 'دلیل نادیده گرفتن (الزامی)',
  notReadyWarn:
    'NOT_CONTROL_READY — یافته‌های برنامه را در MSP اصلاح کنید، CRE را دوباره اجرا و JSON را وارد کنید.',
  fixAndRerun: 'برنامه را اصلاح و CRE Phase 1 را بیرون از MSA دوباره اجرا کنید، سپس JSON را وارد کنید.',
  generatePlan: 'تولید برنامه روزانه',
  issuePlan: 'صدور برنامه',
  workOrders: 'دستورکارها',
  submitActual: 'ثبت واقعی',
  approveActual: 'تأیید',
  rejectActual: 'رد',
  planned: 'برنامه',
  actual: 'واقعی',
  variance: 'انحراف',
  productivity: 'بهره‌وری',
  project: 'پروژه',
  selectProject: 'انتخاب پروژه',
  noRuns: 'هنوز اجرای CRE وارد نشده است.',
  noPlans: 'هنوز برنامه روزانه ندارید.',
  emptyPromote: 'خروجی CONTROL_READY را وارد کنید، سپس ردیف‌های READY را ارتقا دهید.',
  status: 'وضعیت',
  location: 'محل',
  crew: 'گروه کاری',
  quantity: 'مقدار',
  personDays: 'نفر-روز',
  exportCsv: 'خروجی CSV',
  loading: 'در حال بارگذاری…',
  loadingOps: 'در حال بارگذاری عملیات کارگاه…',
  error: 'خطایی رخ داد.',
  success: 'ذخیره شد.',
  planDate: 'تاریخ برنامه',
  notes: 'یادداشت',
  createPlan: 'ایجاد پیش‌نویس',
  fieldState: 'وضعیت فیلد',
}

export type SiteOpsMessages = typeof FA

export function getSiteOpsMessages(locale?: FormLocale | string): SiteOpsMessages {
  return FA
}
