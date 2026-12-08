/**
 * @file shared/lib/i18n/storekeeper.ts
 * @purpose تنظیمات و برچسب‌ها — زیرساخت مشترک سامانه (storekeeper)
 * @safe-to-edit YES
 * @affects زیرساخت مشترک سامانه
 * @depends-on features/project-init/lib/i18n/types
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'


const FA = {
  title: 'داشبورد انباردار',
  description: 'مدیریت موجودی انبار، اسکن فاکتور با هوش مصنوعی و ثبت ورود و خروج.',
  totalItems: 'کل اقلام',
  lowStock: 'کمبود موجودی',
  incomingToday: 'ورود امروز',
  outgoingToday: 'خروج امروز',
  stockTable: 'موجودی انبار',
  transactionsTable: 'تراکنش‌های اخیر',
  aiScanner: 'اسکنر فاکتور (AI)',
  takePhoto: 'عکس بگیر',
  uploadInvoice: 'آپلود فاکتور',
  analyzeWithAi: 'تحلیل با AI',
  analyzing: 'در حال تحلیل فاکتور…',
  extractedItems: 'اقلام استخراج‌شده',
  addRow: 'افزودن ردیف',
  confirmSave: 'تأیید و ذخیره در انبار',
  confirmDispatch: 'تأیید و کسر از انبار',
  saving: 'در حال ذخیره…',
  successSaved: 'موجودی با موفقیت به‌روز شد.',
  successDispatched: 'خروج کالا با موفقیت ثبت شد.',
  noProject: 'پروژه فعال نیست. ابتدا از داشبورد یک پروژه انتخاب کنید.',
  name: 'نام',
  currentStock: 'موجودی',
  unit: 'واحد',
  minStock: 'حداقل',
  status: 'وضعیت',
  quantity: 'مقدار',
  type: 'نوع',
  date: 'تاریخ',
  note: 'یادداشت',
  ok: 'مناسب',
  low: 'کم',
  emptyStock: 'هنوز قلمی ثبت نشده. فاکتور را اسکن کنید یا دستی اضافه کنید.',
  emptyTransactions: 'هنوز تراکنشی ثبت نشده.',
  selectProject: 'پروژه',
  deleteRow: 'حذف ردیف',
  scanHint: 'با دوربین موبایل فاکتور یا رسید انبار را عکس بگیرید.',
  loadError: 'بارگذاری اطلاعات انبار ناموفق بود.',
  analyzeError: 'تحلیل AI ناموفق بود. عکس واضح‌تری بگیرید.',
  saveError: 'ذخیره موجودی ناموفق بود.',
  noExtracted: 'حداقل یک قلم با نام و مقدار وارد کنید.',
  receiveStock: 'ثبت ورود کالا (IN)',
  dispatchStock: 'ثبت خروج کالا (OUT)',
  receiveHint: 'فاکتور را با AI اسکن کنید یا اگر خوانا نیست، دستی وارد کنید.',
  dispatchHint: 'ثبت مصالح خروجی از انبار — ورود دستی یا عکس سند.',
  stockIn: 'ورود',
  stockOut: 'خروج',
  manualEntry: 'ورود دستی',
  manualHint: 'اقلام را از روی فاکتور با دست تایپ کنید — عکس لازم نیست.',
  invoiceDate: 'تاریخ فاکتور',
  invoiceNumber: 'شماره فاکتور',
  invoiceNumberOptional: 'اختیاری',
  invoiceDateRequired: 'تاریخ فاکتور الزامی است.',
  itemsToReceive: 'اقلام ورودی',
  defaultUnit: 'عدد',
  manualInvoiceNote: 'ثبت دستی فاکتور',
  manualDispatchNote: 'ثبت دستی خروج',
  aiReceiptNote: 'رسید فاکتور با هوش مصنوعی',
  aiDispatchNote: 'سند خروج با هوش مصنوعی',
  invoicePreviewAlt: 'پیش‌نمایش فاکتور',
}

export function getStorekeeperMessages(locale?: FormLocale): typeof FA {
  return FA
}

export type StorekeeperMessages = typeof FA
