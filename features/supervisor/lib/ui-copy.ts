/**
 * @file features/supervisor/lib/ui-copy.ts
 * @purpose برچسب‌های باقی‌مانده UI سرپرست کارگاه — FA / EN (DE→EN)
 * @safe-to-edit YES
 * @affects گزارش روزانه، بک‌گراند، نمای کلی، نقشه زون
 * @depends-on shared/lib/i18n/make-live-copy
 */

import { makeLiveCopy } from '@/shared/lib/i18n/make-live-copy'

const PUNCT_FA = {
  percent: '٪',
  listSep: '، ',
  persianDigits: '۰۱۲۳۴۵۶۷۸۹',
  arabicDigits: '٠١٢٣٤٥٦٧٨٩',
} as const


export const SUPERVISOR_PUNCT = makeLiveCopy({
  fa: PUNCT_FA,
})

const COPY_FA = {
  pct: (n: string | number) => `${n}${PUNCT_FA.percent}`,
  labeledPct: (label: string, n: string | number) => `${label}: ${n}${PUNCT_FA.percent}`,
  weekN: (n: string) => `هفته ${n}`,
  notReached: 'هنوز نرسیده',
  dayProgress: 'پیشرفت روز',
  cumulative: 'تجمعی',
  currentWeek: '(جاری)',
  weekProgress: 'پیشرفت هفته:',
  cumulativeColon: 'تجمعی:',
  start: 'شروع:',
  finish: 'پایان:',
  locationPrefix: 'محل:',
  recorded: 'ثبت شده',
  todayCumulativePct: 'درصد پیشرفت تجمعی امروز',
  todayRecord: 'ثبت امروز',
  todayProgress: 'پیشرفت امروز:',
  waitingToday: 'در انتظار ثبت امروز',
  edit: 'ویرایش',
  cancel: 'انصراف',
  between: (min: string, max: string) => `عددی بین ${min} و ${max} وارد کنید`,
  selectProject: 'ابتدا یک پروژه انتخاب کنید.',
  todayReportDate: 'امروز — تاریخ گزارش روزانه',
  reportableActivity: 'فعالیت قابل گزارش',
  remainingToday: (n: string) => `${n} فعالیت باقی‌مانده برای ثبت امروز`,
  hintStrong: 'فعالیت‌های ایام جاری',
  hintBefore: 'همه ',
  hintAfter: ' و کارهای قبلی که هنوز 100٪ نشده‌اند اینجا می‌آیند.',
  hintLine2:
    'اگر فعالیت قبلی 100٪ شود، فعالیت بعدی حتی قبل از تاریخ شروع برنامه‌ای هم برای ثبت درصد می‌آید.',
  filterAll: (n: string) => `همه (${n})`,
  filterCurrent: (n: string) => `ایام جاری (${n})`,
  filterPast: (n: string) => `کار قبلی (${n})`,
  noSubItems:
    'هنوز زیرشاخه از دفتر فنی ثبت نشده — در داشبورد دفتر فنی → «برنامه زمانبندی» زیرشاخه و مقدار تعریف کنید.',
  sectionHeader: 'سرتیتر فعالیت',
  itemSaved: 'این مورد ثبت شد.',
  voicePct: (name: string, pct: number) => `${name}: ${pct}${PUNCT_FA.percent}`,
  previousReports: 'گزارش‌های ثبت‌شده قبلی',
  activityCol: 'فعالیت (آخرین نسخه برنامه)',
  legendDayPct: ' درصد تجمعی ثبت‌شده در آن روز',
  legendWindow: 'بازهٔ همان فعالیت در برنامه زمان‌بندی',
  today: 'امروز',
  friday: 'جمعه',
  recordedHoliday: 'تعطیل ثبت‌شده',
  grayParents: 'ردیف‌های خاکستری سرشاخه‌اند و درصدشان از زیرشاخه‌ها حساب می‌شود.',
  totalProgress: 'پیشرفت کل',
  quickProgress: 'نمای سریع پیشرفت پروژه',
  sameWeighted: 'همان میانگین وزنی منحنی بالا تا امروز',
  donePct: (n: string) => `انجام‌شده ${n}${PUNCT_FA.percent}`,
  remainingPct: (n: string) => `باقی‌مانده ${n}${PUNCT_FA.percent}`,
  pick: 'انتخاب',
  loadingMap: 'بارگذاری نقشه…',
} as const


export const SUPERVISOR_COPY = makeLiveCopy({
  fa: COPY_FA,
})

const ZONE_FA = {
  discipline: 'رشته نقشه',
  pickDrawing: 'انتخاب نقشه — پیش‌نمایش (بارگذاری دفتر فنی)',
  noDrawingsInDiscipline: 'در این رشته هنوز نقشه‌ای از دفتر فنی بارگذاری نشده است.',
  zoneColor: 'رنگ زون:',
  drawTool: 'ابزار ترسیم:',
  zoneShape: 'شکل زون:',
  marking: 'علامت‌گذاری:',
  eraseMarks: 'پاک‌کردن علامت‌ها',
  saveText: 'ثبت متن',
} as const


export const ZONE_MAP_COPY = makeLiveCopy({
  fa: ZONE_FA,
})

const PREVIEW_FA = {
  dwgUnsupported: 'پیش‌نمایش DWG در مرورگر پشتیبانی نمی‌شود',
  dwgHint: 'فایل بارگذاری‌شده ذخیره شده — برای زون‌بندی از نقشه PDF استفاده کنید.',
  improvingQuality: 'در حال بهبود کیفیت…',
  previewUnavailable: 'پیش‌نمایش در دسترس نیست',
} as const


export const DRAWING_PREVIEW_COPY = makeLiveCopy({
  fa: PREVIEW_FA,
})
