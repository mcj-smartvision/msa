/**
 * @file shared/lib/i18n/accountant.ts
 * @purpose تنظیمات و برچسب‌ها — زیرساخت مشترک سامانه (accountant)
 * @safe-to-edit YES
 * @affects زیرساخت مشترک سامانه
 * @depends-on features/project-init/lib/i18n/types, features/finance/lib/invoice-types, shared/lib/i18n/payables
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import type { FinancialInvoiceStatus, VendorBillStatus } from '@/features/finance/lib/invoice-types'
import { getPayableStatusLabel } from '@/shared/lib/i18n/payables'


const FA = {
  title: 'داشبورد حسابداری',
  description: 'جریان نقدینگی، صورت‌وضعیت‌های کارفرما، بدهی به تأمین‌کنندگان و ارزش انبار.',
  progressInvoiceDescription: 'صورت‌وضعیت‌های ارسالی از دفتر فنی — جاری، قطعی و تأیید شده.',
  progressInvoiceTab: 'صورت وضعیت',
  overheadTab: 'هزینه بالاسری کارگاه',
  overheadDescription:
    'ماتریس ماهانه هزینه‌های بالاسری کارگاه، روی همان ماه‌هایی که برنامه زمان‌بندی دارد.',
  overheadPerCapitaTab: 'هزینه سرانه بالاسری',
  overheadPerCapitaDescription:
    'هزینه بالاسری هر ماه به نسبت وزن کسب‌شدهٔ فعالیت‌ها، با دو جمع: هزینهٔ واقعی ثبت‌شده و جمع کار انجام‌شده.',
  liveCostsTab: 'هزینه تا این لحظه',
  liveCostsDescription:
    'کل هزینه کارگاه تا امروز: بالاسری ماه‌های بسته، برآورد این ماه، کارکرد پیمانکاران و خرید کارفرمایی؛ با نمودار هزینه نسبت به زمان و هزینهٔ هر آیتم برنامه.',
  contractorCostsTab: 'هزینه پیمانکاران کارگاه',
  contractorCostsDescription:
    'هزینه‌های انجام‌شده کارگاه به تفکیک پیمانکار و ماه جلالی، از مقدار × قیمت واحد × پیشرفت فیزیکی.',
  employerPurchasesTab: 'خرید کارفرمایی',
  employerPurchasesDescription:
    'کالاهایی که کارفرما خریده، هر کدام با سهم درصدی به یک یا چند آیتم برنامهٔ زمان‌بندی.',
  progressInvoiceList: 'فهرست صورت‌وضعیت‌ها',
  progressCurrent: 'جاری',
  progressFinal: 'قطعی',
  progressApproved: 'تأیید شده',
  progressCount: 'عدد',
  progressInvoiceNo: 'شماره',
  progressInvoiceName: 'نام',
  progressAmount: 'مبلغ کارکرد',
  progressEmpty: 'هنوز صورت‌وضعیتی ثبت نشده است.',
  selectProjectHint: 'ابتدا یک پروژه انتخاب کنید.',
  addInvoice: 'ثبت صورت‌وضعیت جدید',
  manageExpenses: 'مدیریت هزینه‌ها',
  managePayables: 'بدهی پیمانکاران',
  noProject: 'پروژه فعالی وجود ندارد. از مدیر بخواهید شما را به‌عنوان حسابدار پروژه تعیین کنید.',
  totalInvoiced: 'کل صورت‌وضعیت‌های صادر شده',
  totalPaid: 'وصول شده',
  outstandingReceivables: 'تایید شده و معوق',
  unpaidVendorBills: 'بدهی سررسید شده به تأمین‌کنندگان',
  alertsTitle: 'اخطارها و اقدامات فوری',
  noAlerts: 'اخطار مالی فوری وجود ندارد.',
  invoicesTable: 'جدول صورت‌وضعیت‌های کارفرما',
  vendorBillsTitle: 'بدهی‌ها و ارزش انبار',
  vendorBillsTable: 'قبوض پرداخت‌نشده تأمین‌کنندگان',
  stockValuation: 'ارزش ریالی کل موجودی انبار',
  stockValuationHint: 'مجموع موجودی × قیمت واحد هر قلم',
  newInvoice: 'ثبت صورت‌وضعیت جدید',
  editFinancial: 'ویرایش وضعیت مالی',
  recordPayment: 'ثبت دریافتی جدید',
  invoiceNo: 'شماره صورت‌وضعیت',
  period: 'دوره',
  periodStart: 'شروع دوره',
  periodEnd: 'پایان دوره',
  grossAmount: 'مبلغ ناخالص (تومان)',
  invoiceDate: 'تاریخ صورت‌وضعیت',
  dueDate: 'سررسید',
  amount: 'مبلغ درخواستی',
  approvedAmount: 'مبلغ تأییدشده',
  paidAmount: 'مبلغ وصول‌شده',
  retentionHeld: 'سپرده / کسورات',
  status: 'وضعیت',
  vendor: 'تأمین‌کننده',
  billDate: 'تاریخ فاکتور',
  remaining: 'مانده',
  save: 'ذخیره',
  cancel: 'انصراف',
  saving: 'در حال ذخیره…',
  selectProject: 'پروژه',
  loadError: 'بارگذاری اطلاعات مالی ناموفق بود.',
  saveError: 'ذخیره ناموفق بود.',
  successSaved: 'با موفقیت ذخیره شد.',
  successPayment: 'دریافتی ثبت شد.',
  emptyInvoices: 'هنوز صورت‌وضعیتی ثبت نشده است.',
  emptyVendorBills: 'قبض پرداخت‌نشده‌ای وجود ندارد.',
  paymentAmount: 'مبلغ دریافتی (تومان)',
  paymentHint: 'این مبلغ به مجموع وصول‌شده اضافه می‌شود.',
  alertApprovedUnpaid: 'صورت‌وضعیت تأییدشده با پرداخت ناقص',
  alertUnderReview: 'صورت‌وضعیت مدت‌ها در حال بررسی',
  alertVendorOverdue: 'قبض تأمین‌کننده سررسید گذشته',
  days: 'روز',
  overdue: 'سررسید گذشته',
  delayed: 'معوق',
  costsTable: 'خلاصه هزینه‌ها',
  addCost: 'ثبت هزینه',
  emptyCosts: 'هنوز هزینه‌ای ثبت نشده است.',
  costType: 'نوع هزینه',
  costDate: 'تاریخ',
  costDescription: 'شرح',
  totalAc: 'جمع هزینه واقعی (AC)',
  costAmount: 'مبلغ (تومان)',
  invoiceRef: 'مرجع فاکتور',
  costsSummaryHint:
    'هزینه‌های خرد (سیمان، گچ، مصالح و …) در بخش مدیریت هزینه‌ها ثبت می‌شوند — در این داشبورد فقط خلاصه نمایش داده می‌شود.',
  costsByType: 'هزینه به تفکیک نوع',
  openExpenseManagement: 'ورود به مدیریت هزینه‌ها',
} as const

const INVOICE_STATUS_FA: Record<FinancialInvoiceStatus, string> = {
  draft: 'پیش‌نویس',
  submitted: 'ارسال‌شده',
  under_review: 'در حال بررسی',
  approved: 'تأییدشده',
  paid: 'پرداخت‌شده',
}


export function getAccountantMessages(locale?: FormLocale) {
  return FA
}

export type AccountantMessages = typeof FA

export function getInvoiceStatusLabel(status: FinancialInvoiceStatus, locale?: FormLocale): string {
  return INVOICE_STATUS_FA[status]
}

export function getVendorStatusLabel(status: VendorBillStatus, locale: FormLocale): string {
  return getPayableStatusLabel(status, locale)
}
