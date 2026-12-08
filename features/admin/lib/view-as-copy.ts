/**
 * @file features/admin/lib/view-as-copy.ts
 * @purpose برچسب مشاهده داشبورد اعضا توسط ادمین
 * @safe-to-edit YES
 * @affects کنترل سنتر (کشوی داشبورد پرسنل و نوار پایین)
 * @depends-on nothing
 */

export const VIEW_AS_ACCOUNT_COPY = {
  menuLabel: 'داشبورد اعضا',
  menuAria: 'انتخاب داشبورد پرسنل',
  hint: 'داشبورد هر نفر را دقیقاً مثل ورود خودش ببینید.',
  search: 'جستجوی نام، سمت یا ایمیل…',
  empty: 'عضوی پیدا نشد.',
  loading: 'در حال بارگذاری پرسنل…',
  failed: 'بارگذاری فهرست پرسنل ناموفق بود.',
  noRole: 'بدون سمت',
  activeNow: 'در حال مشاهده',
  exit: 'خروج از حالت مشاهده',
  adminSession: 'وارد شده به عنوان ادمین',
  viewingAs: (name: string) => `مشاهده داشبورد: ${name}`,
  backToControl: 'بازگشت به کنترل سنتر',
  noRoleDashboard: 'این عضو داشبورد زنده ندارد',
} as const
