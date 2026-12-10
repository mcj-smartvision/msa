/**
 * @file shared/lib/i18n/expenses.ts
 * @purpose تنظیمات و برچسب‌ها — زیرساخت مشترک سامانه (expenses)
 * @safe-to-edit YES
 * @affects زیرساخت مشترک سامانه
 * @depends-on features/project-init/lib/i18n/types, features/finance/lib/expense-types
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import type { AccountingDocumentStatus } from '@/features/finance/lib/expense-types'


const FA = {
  title: 'مدیریت هزینه‌ها',
  pageDescription:
    'مدیریت هزینه‌های پروژه با قفل‌شدن پس از نهایی‌سازی، اصلاحات کنترل‌شده و تاریخچه کامل.',
  backToDashboard: 'داشبورد حسابداری',
  selectProject: 'پروژه',
  noProject: 'پروژه فعالی تخصیص داده نشده است.',
  loadError: 'بارگذاری هزینه‌ها ناموفق بود.',
  saveError: 'ذخیره ناموفق بود.',
  successSaved: 'با موفقیت ذخیره شد.',
  successFinalized: 'سند نهایی و قفل شد.',
  successCancelled: 'سند لغو شد.',
  successCorrection: 'سند اصلاحی ایجاد شد.',
  successReversed: 'سند برگشت داده شد.',
  successImported: 'ورود اطلاعات انجام شد.',
  filters: 'فیلترها',
  category: 'دسته‌بندی',
  dateFrom: 'از تاریخ',
  dateTo: 'تا تاریخ',
  supplier: 'تأمین‌کننده / فروشنده',
  status: 'وضعیت سند',
  search: 'جستجو',
  searchPlaceholder: 'شماره سند، فاکتور، شرح…',
  costType: 'نوع هزینه',
  all: 'همه',
  applyFilters: 'اعمال',
  clearFilters: 'پاک کردن',
  tableTitle: 'اسناد هزینه',
  documentNo: 'شماره سند',
  invoiceNo: 'شماره فاکتور',
  date: 'تاریخ',
  amount: 'مبلغ (تومان)',
  description: 'شرح',
  actions: 'عملیات',
  empty: 'سند هزینه‌ای یافت نشد.',
  locked: 'قفل‌شده',
  duplicate: 'تکراری',
  correctionOf: 'اصلاح سند',
  reversalOf: 'برگشت سند',
  page: 'صفحه',
  of: 'از',
  rowsPerPage: 'تعداد در صفحه',
  sortBy: 'مرتب‌سازی',
  view: 'مشاهده',
  editDraft: 'ویرایش پیش‌نویس',
  finalize: 'نهایی‌سازی',
  submit: 'ارسال',
  createCorrection: 'ایجاد اصلاحیه',
  cancelDoc: 'لغو',
  reverse: 'برگشت',
  exportPdf: 'خروجی PDF',
  exportCsv: 'خروجی CSV',
  exportExcel: 'خروجی Excel',
  importCsv: 'ورود از CSV/Excel',
  addExpense: 'هزینه جدید',
  formTitle: 'سند هزینه',
  formEditTitle: 'ویرایش پیش‌نویس هزینه',
  saveDraft: 'ذخیره پیش‌نویس',
  saving: 'در حال ذخیره…',
  cancel: 'انصراف',
  reason: 'دلیل',
  reasonRequired: 'وارد کردن دلیل الزامی است.',
  amountRequired: 'مبلغ باید بزرگ‌تر از صفر باشد.',
  detailTitle: 'فاکتور فروش',
  auditHistory: 'تاریخچه / نسخه‌ها',
  lineItems: 'ردیف‌های هزینه',
  noLines: 'ردیفی ثبت نشده است.',
  noRevisions: 'هنوز نسخه‌ای ثبت نشده است.',
  createdAt: 'ایجاد',
  finalizedAt: 'نهایی‌سازی',
  duplicateWarning: 'احتمال سند تکراری',
  duplicateForce: 'ذخیره با وجود هشدار',
  markDuplicate: 'علامت‌گذاری تکراری و لغو',
  importTitle: 'ورود هزینه‌ها',
  importPreview: 'پیش‌نمایش',
  importValidate: 'اعتبارسنجی',
  importConfirm: 'ورود ردیف‌های معتبر',
  importMapping: 'نگاشت ستون‌ها',
  importErrors: 'گزارش خطا',
  importFile: 'انتخاب فایل CSV',
  statusHelp:
    'پیش‌نویس = قابل ویرایش. ارسال‌شده/نهایی = قفل. پس از نهایی‌سازی از اصلاح، برگشت یا لغو استفاده کنید.',
  confirmFinalize: 'سند نهایی و قفل شود؟ پس از آن قابل ویرایش مستقیم نیست.',
  confirmCancel: 'این سند لغو شود؟ حذف فیزیکی انجام نمی‌شود (لغو نرم).',
  legacyTitle: 'هزینه‌های قبلی پیدا شد',
  legacyHint:
    'هزینه‌هایی که قبل از «مدیریت هزینه‌ها» ثبت شده‌اند در جدول قدیمی هستند. آن‌ها را به اسناد هزینهٔ همین پروژه منتقل کنید.',
  legacyCount: 'هزینه قدیمی',
  migrateLegacy: 'انتقال هزینه‌های قبلی',
  migrateSuccess: 'هزینه‌های قبلی به مدیریت هزینه‌ها منتقل شد.',
  activeProject: 'پروژه فعال',
  scanTitle: 'اسکن فاکتور / رسید',
  scanHint:
    'عکس بگیرید یا تصویر آپلود کنید. هوش مصنوعی فرم را به‌صورت پیش‌نویس پر می‌کند — قبل از ذخیره بررسی و ویرایش کنید.',
  takePhoto: 'عکس گرفتن',
  uploadPhoto: 'آپلود تصویر',
  analyzeWithAi: 'تحلیل با هوش مصنوعی',
  analyzing: 'در حال تحلیل…',
  analyzeError: 'خواندن سند ممکن نشد. فرم را دستی پر کنید یا عکس دیگری بگیرید.',
  analyzeSuccess: 'فیلدها از روی تصویر پر شد. قبل از ذخیره حتماً بررسی کنید.',
  clearScan: 'پاک کردن عکس',
  aiDraftBadge: 'پیش‌نویس هوش مصنوعی — قبل از ذخیره تأیید کنید',
  invoicePreview: 'پیش‌نمایش فاکتور — قبل از ذخیره با عکس مقایسه کنید',
} as const

const STATUS_FA: Record<AccountingDocumentStatus, string> = {
  draft: 'پیش‌نویس',
  submitted: 'ارسال‌شده',
  finalized: 'نهایی‌شده',
  corrected: 'اصلاح‌شده',
  cancelled: 'لغو‌شده',
  reversed: 'برگشت‌خورده',
}


export function getExpenseMessages(locale: FormLocale) {
  return FA
}

export type ExpenseMessages = typeof FA

export function getExpenseStatusLabel(
  status: AccountingDocumentStatus,
  locale: FormLocale
): string {
  return STATUS_FA[status]
}
