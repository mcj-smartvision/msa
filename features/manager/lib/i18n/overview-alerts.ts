/**
 * @file features/manager/lib/i18n/overview-alerts.ts
 * @purpose Localized schedule-alert groups and common overview reason strings
 * @safe-to-edit YES
 * @affects load-manager-overview
 * @depends-on features/project-init/lib/i18n/types, shared/lib/i18n/pick-messages
 */

import type { FormLocale } from '@/features/project-init/lib/i18n/types'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'
import type { ManagerAlert } from '@/features/manager/lib/overview-types'
import type { ScheduleAlertSeverity } from '@/features/schedule/lib/float-alerts'

type ScheduleGroup = {
  severities: ScheduleAlertSeverity[]
  level: ManagerAlert['level']
  title: string
  cause: string
  impact: string
  suggestion: string
}

const SCHEDULE_GROUPS_FA: ScheduleGroup[] = [
  {
    severities: ['negative'],
    level: 'critical',
    title: 'شناوری منفی روی مسیر بحرانی',
    cause: 'فعالیت‌هایی که شناوری آن‌ها منفی شده است.',
    impact: 'تاریخ پایان پروژه با روند فعلی عقب می‌افتد.',
    suggestion:
      'برنامهٔ جبرانی (شیفت اضافه یا نیروی بیشتر) برای این فعالیت‌ها تصویب و با سرپرست کارگاه هماهنگ کنید.',
  },
  {
    severities: ['urgent', 'critical'],
    level: 'warning',
    title: 'فعالیت‌های بحرانی با پیشرفت کند',
    cause: 'فعالیت‌های مسیر بحرانی که نرخ پیشرفتشان از برنامه پایین‌تر است.',
    impact: 'هر روز تأخیر این فعالیت‌ها مستقیماً پایان پروژه را عقب می‌اندازد.',
    suggestion: 'علت کندی (نیرو، مصالح یا جبههٔ کاری) را از سرپرست کارگاه بپرسید و منابع را جابه‌جا کنید.',
  },
  {
    severities: ['near_critical', 'fast_consumption'],
    level: 'warning',
    title: 'فعالیت‌های نزدیک به مسیر بحرانی',
    cause: 'شناوری این فعالیت‌ها کم است یا سریع‌تر از حد مجاز مصرف می‌شود.',
    impact: 'با چند روز تأخیر دیگر روی مسیر بحرانی قرار می‌گیرند.',
    suggestion: 'پیش از ورود به مسیر بحرانی، توالی و منابع این فعالیت‌ها را بازبینی کنید.',
  },
]


const REASONS_FA = {
  notBuilt: 'جدول‌های این بخش هنوز در پایگاه داده ساخته نشده‌اند.',
  evmLoadFailed: 'بارگذاری شاخص‌های EVM ناموفق بود',
  inboxLoadFailed: 'بارگذاری کارتابل ناموفق بود',
  genericError: 'خطا',
  attendanceLoadFailed: 'بارگذاری تردد امروز ناموفق بود',
  ncrLoadFailed: 'بارگذاری NCR ناموفق بود',
  hseMissing: 'هنوز هشدار HSE از سرپرست کارگاه برای این پروژه ثبت نشده است.',
  hseLoadFailed: 'بارگذاری هشدارهای HSE ناموفق بود',
  invoicesMissing: 'هنوز صورت‌وضعیتی برای کارفرما در این پروژه ثبت نشده است.',
  invoicesLoadFailed: 'بارگذاری صورت‌وضعیت‌ها ناموفق بود',
  unnamedPackage: 'بستهٔ کاری بدون نام',
  unnamedWorkOrder: 'دستور کار بدون نام',
  sitePlanLoadFailed: 'بارگذاری برنامهٔ روزانهٔ کارگاه ناموفق بود',
  progressUnavailable: 'شاخص‌های EVM در دسترس نیست.',
  curveNeedsBaseline: 'برای رسم منحنی، فعالیت‌ها باید تاریخ baseline و بودجه (یا وزن) داشته باشند.',
  unnamedPerson: 'بدون نام',
  inventoryMissing: 'هنوز کالایی در انبار این پروژه ثبت نشده است.',
  inventoryMissingShort: 'هنوز کالایی در انبار ثبت نشده است.',
  unnamedActivity: 'فعالیت بدون نام',
  costOverEarned: 'هزینهٔ واقعی بیشتر از ارزش کار انجام‌شده',
  criticalFloatBurn: 'مصرف شناوری مسیر بحرانی',
  overallBehind: 'عقب‌ماندگی کلی پروژه از برنامه',
  costOverBudgetTrend: 'با این روند، هزینهٔ تمام‌شدهٔ پروژه از بودجه عبور می‌کند.',
  scheduleSlipTrend: 'با این روند، پروژه دیرتر از تاریخ قراردادی تمام می‌شود.',
  costSuggestion:
    'اسناد هزینه را با پیشرفت تأییدشده تطبیق دهید و هزینه‌های بدون پیشرفت متناظر را بررسی کنید.',
  scheduleSuggestion: 'فعالیت‌های عقب‌افتاده را اولویت‌بندی و برنامهٔ جبرانی را تصویب کنید.',
  stockEmptyTitle: 'موجودی مصالح تمام شده است',
  stockEmptyCause: 'موجودی انبار برای این اقلام به صفر رسیده است.',
  stockEmptyImpact: 'فعالیت‌های وابسته به این مصالح متوقف می‌شوند.',
  stockEmptySuggestion: 'سفارش فوری خرید یا انتقال از انبار دیگر را با تدارکات پیگیری کنید.',
  stockLowTitle: 'مصالح زیر حداقل موجودی',
  stockLowCause: 'موجودی این اقلام به حداقل مجاز رسیده است.',
  stockLowImpact: 'در صورت تأخیر در خرید، فعالیت‌های وابسته کند می‌شوند.',
  stockLowSuggestion: 'سفارش خرید را پیش از تمام‌شدن موجودی ثبت کنید.',
  stockLowItem: (name: string, current: string, min: string) => `${name} (${current} از ${min})`,
  ncrCriticalTitle: 'عدم انطباق بحرانی باز',
  ncrCriticalCause: 'NCR با شدت بحرانی بسته نشده است.',
  ncrCriticalImpact: 'ادامهٔ کار در محدودهٔ NCR ریسک کیفی و دوباره‌کاری دارد.',
  ncrCriticalSuggestion: 'کار در محدودهٔ NCR را تا اقدام اصلاحی و بازرسی مجدد متوقف کنید.',
  ncrUnnumbered: 'NCR بدون شماره',
  noMemberWithRole: (role: string) => `هیچ عضوی با سمت «${role}» در این پروژه ثبت نشده است.`,
  pulseDailyLabel: 'گزارش روزانهٔ سرپرست',
  pulseDailyDetail: (date: string, approved: boolean) =>
    `گزارش ${date}${approved ? ' · تأییدشده' : ' · منتظر تأیید'}`,
  pulseWarehouseLabel: 'موجودی انبار مرکزی',
  pulseItemCount: (n: string) => `${n} قلم کالا`,
  pulseHseLabel: 'چک‌لیست ایمنی HSE',
  pulseGateLabel: 'گیت حراست و حضور و غیاب',
  pulseGatesActive: (n: string) => `${n} گیت فعال`,
  pulseNoGates: 'گیتی تعریف نشده',
  physicalWeightMissing: 'وزن فیزیکی فعالیت‌های برنامه تعریف نشده است.',
  baselineMissing:
    'برنامهٔ مبنا (baseline) برای فعالیت‌ها ثبت نشده است؛ تأخیر نسبت به برنامه قابل محاسبه نیست.',
  sourceSitePlan: 'برنامهٔ روزانهٔ کارگاه',
  sourceInventory: 'موجودی انبار',
  sourceOpenNcrs: 'NCRهای باز',
  sourcePlanningAlerts: 'هشدارهای برنامه‌ریزی',
  listSep: '، ',
  projectIdRequired: 'projectId لازم است',
  neverActivity: 'هنوز فعالیتی ثبت نشده است.',
  neverDaily: 'هنوز گزارش روزانه‌ای برای این پروژه ثبت نشده است.',
  neverWarehouse: 'هنوز کالایی در انبار ثبت نشده است.',
  hseDemo: 'ماژول HSE هنوز به دادهٔ واقعی متصل نشده است؛ صفحهٔ ایمنی فعلاً دادهٔ نمایشی دارد.',
  neverGate: 'هنوز ترددی از گیت ثبت نشده است.',
  stoppedWorkOrders: 'دستور کارهای متوقف برنامهٔ امروز کارگاه (تطبیق WBS)',
  stoppedWoLabel: (constraints: string) =>
    constraints ? `دستور کار متوقف — ${constraints}` : 'دستور کار امروز «متوقف» ثبت شده',
  openPlanningAlerts: 'هشدارهای باز برنامه‌ریزی',
  openPlanningAlert: 'هشدار باز برنامه‌ریزی',
}

export function getOverviewScheduleGroups(locale: FormLocale): ScheduleGroup[] {
  return pickMessages(locale, { fa: SCHEDULE_GROUPS_FA })
}

export function getOverviewReasons(locale: FormLocale): typeof REASONS_FA {
  return pickMessages(locale, { fa: REASONS_FA })
}
