/**
 * @file shared/lib/i18n/payables.ts
 * @purpose تنظیمات و برچسب‌ها — زیرساخت مشترک سامانه (payables)
 * @safe-to-edit YES
 * @affects زیرساخت مشترک سامانه
 * @depends-on features/project-init/lib/i18n/types, features/finance/lib/payable-types
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import type { PayableStatus, PayableType, PaymentMethod } from '@/features/finance/lib/payable-types'


const FA = {
  title: 'بدهی پیمانکاران',
  pageDescription:
    'بدهی پیمانکار جدا از هزینه ثبت می‌شود. پرداخت فقط مانده بدهی را کم می‌کند — هزینهٔ شناسایی‌شده پاک نمی‌شود.',
  backToDashboard: 'داشبورد حسابداری',
  manageExpenses: 'مدیریت هزینه‌ها',
  selectProject: 'پروژه',
  noProject: 'پروژه فعالی تخصیص داده نشده است.',
  loadError: 'بارگذاری بدهی‌ها ناموفق بود.',
  saveError: 'ذخیره ناموفق بود.',
  successSaved: 'با موفقیت ذخیره شد.',
  successPayment: 'پرداخت ثبت شد. مانده بدهی به‌روز شد.',
  totalRecognized: 'هزینه شناسایی‌شده پیمانکاران',
  totalOpen: 'بدهی باز',
  totalPaid: 'پرداخت‌شده به پیمانکاران',
  overdueAmount: 'مانده سررسید گذشته',
  tableTitle: 'فهرست بدهی‌ها',
  contractor: 'پیمانکار',
  amount: 'مبلغ (تومان)',
  paidAmount: 'پرداخت‌شده',
  remaining: 'مانده',
  dueDate: 'سررسید',
  status: 'وضعیت',
  description: 'شرح',
  relatedDoc: 'سند مرتبط',
  billDate: 'تاریخ سند',
  type: 'نوع',
  actions: 'عملیات',
  empty: 'هنوز بدهی پیمانکاری ثبت نشده است.',
  addPayable: 'بدهی جدید',
  recordPayment: 'ثبت پرداخت',
  cancelPayable: 'لغو',
  viewPayments: 'پرداخت‌ها',
  formTitle: 'ثبت بدهی پیمانکار',
  paymentTitle: 'ثبت پرداخت روی بدهی',
  paymentAmount: 'مبلغ پرداخت (تومان)',
  paymentDate: 'تاریخ پرداخت',
  paymentMethod: 'روش پرداخت',
  reference: 'شماره پیگیری',
  notes: 'یادداشت',
  save: 'ذخیره',
  cancel: 'انصراف',
  saving: 'در حال ذخیره…',
  search: 'جستجوی پیمانکار / شرح',
  allStatuses: 'همه وضعیت‌ها',
  ruleHint:
    'مثال: بدهی گچ‌کار 50,000,000 — تا زمان پرداخت نقدی به‌صورت بدهی باز می‌ماند، حتی اگر هزینه قبلاً شناسایی شده باشد.',
} as const

const STATUS_FA: Record<PayableStatus, string> = {
  open: 'باز',
  partial: 'پرداخت جزئی',
  settled: 'تسویه‌شده',
  overdue: 'سررسید گذشته',
  cancelled: 'لغو‌شده',
  check_issued: 'چک صادر شده',
}


const TYPE_FA: Record<PayableType, string> = {
  payable: 'بدهی',
  check_payable: 'بدهی چکی',
  accrued_expense: 'هزینه تعهدی',
}


const METHOD_FA: Record<PaymentMethod, string> = {
  cash: 'نقد',
  transfer: 'حواله',
  check: 'چک',
  other: 'سایر',
}


export function getPayableMessages(locale: FormLocale) {
  return FA
}

export type PayableMessages = typeof FA

export function getPayableStatusLabel(status: string, locale: FormLocale): string {
  const map = STATUS_FA
  if (status in map) return map[status as PayableStatus]
  // Legacy
  if (status === 'Unpaid') return map.open
  if (status === 'PartiallyPaid') return map.partial
  if (status === 'Paid') return map.settled
  return status
}

export function getPayableTypeLabel(type: PayableType, locale: FormLocale): string {
  return TYPE_FA[type]
}

export function getPaymentMethodLabel(method: PaymentMethod, locale: FormLocale): string {
  return METHOD_FA[method]
}
