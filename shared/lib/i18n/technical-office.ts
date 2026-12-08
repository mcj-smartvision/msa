/**
 * @file shared/lib/i18n/technical-office.ts
 * @purpose تنظیمات و برچسب‌ها — زیرساخت مشترک سامانه (technical-office)
 * @safe-to-edit YES
 * @affects زیرساخت مشترک سامانه
 * @depends-on features/project-init/lib/i18n/types
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'


const FA = {
  title: 'دفتر فنی',
  subtitle: 'غنی‌سازی مقادیر و فلگ آمادگی پرداخت — کارگاه ساده می‌ماند.',
  packages: 'پکیج‌های عملیاتی',
  enrich: 'ذخیره غنی‌سازی',
  paymentFlag: 'آمادگی پرداخت',
  reason: 'دلیل',
  exceptions: 'صف استثناها',
  acknowledge: 'تأیید ریسک توسط مدیر پروژه',
  location: 'محل',
  quantity: 'مقدار',
  uom: 'واحد',
  crew: 'گروه کاری',
  category: 'دسته',
  status: 'وضعیت',
  openSiteOps: 'باز کردن Site Ops',
  seedHint: 'ابتدا در Site Ops خروجی CRE را وارد و وظایف READY را ارتقا دهید، سپس اینجا غنی‌سازی کنید.',
  flagNeedsReview: 'NeedsChangeReview',
  flagQtyIncomplete: 'QuantityIncomplete',
  flagPaymentReady: 'PaymentReady',
  flagNotForPayment: 'NotForPayment',
  polesExample: 'مثال: نصب پایه چراغ بدون کابل‌کشی → NeedsChangeReview',
  loading: 'در حال بارگذاری…',
  saved: 'ذخیره شد.',
  error: 'خطایی رخ داد.',
  tabContractors: 'پیمانکار',
  tabDrawings: 'نقشه‌ها',
  tabSendSchedule: 'ارسال برنامه زمانبندی',
  tabEditSchedule: 'ویرایش برنامه زمانبندی',
  tabContractorEvaluation: 'ارزیابی پیمانکاران',
  supervisorTitle: 'مشاهده برنامه کارگاه',
  supervisorHint: 'نمای سرپرست — فقط مشاهده برنامه و لیست‌های دفتر فنی.',
  pickProject: 'ابتدا یک پروژه انتخاب کنید.',
}

export function getTechnicalOfficeMessages(locale: FormLocale | string) {
  return FA
}
