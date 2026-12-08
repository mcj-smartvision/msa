/**
 * @file features/admin/lib/view-as-copy.ts
 * @purpose برچسب مشاهده داشبورد سمت‌ها توسط ادمین
 * @safe-to-edit YES
 * @affects کنترل سنتر (کشوی داشبورد سمت‌ها و نوار پایین)
 * @depends-on nothing
 */

export const VIEW_AS_ACCOUNT_COPY = {
  menuLabel: 'داشبورد سمت‌ها',
  menuAria: 'انتخاب داشبورد سمت‌ها',
  hint: 'داشبورد هر سمت را با همان داده‌های اعضای آن سمت ببینید.',
  empty: 'سمتی با داشبورد زنده پیدا نشد.',
  loading: 'در حال بارگذاری سمت‌ها…',
  failed: 'بارگذاری فهرست سمت‌ها ناموفق بود.',
  noMember: 'بدون عضو',
  peopleCount: (n: number) => `${n.toLocaleString('fa-IR-u-nu-latn')} نفر`,
  activeNow: 'در حال مشاهده',
  adminSection: 'دسترسی ادمین',
  adminRow: 'داشبورد ادمین',
  adminChip: 'ادمین سایت',
  adminHint: 'دسترسی به داشبورد همه سمت‌ها',
  managerRow: 'داشبورد مدیر',
  managerHint: 'نمای مدیریتی پروژه',
  positionsSection: 'سمت‌ها',
  exit: 'خروج از حالت مشاهده',
  adminSession: 'وارد شده به عنوان ادمین',
  viewingAs: (role: string, project: string) =>
    project ? `مشاهده داشبورد ${role} — ${project}` : `مشاهده داشبورد ${role}`,
  backToControl: 'بازگشت به کنترل سنتر',
  returnPill: 'بازگشت به داشبورد ادمین',
  backToAdmin: 'بازگشت به ادمین',
} as const
