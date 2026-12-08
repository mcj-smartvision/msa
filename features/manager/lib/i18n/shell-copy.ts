/**
 * @file features/manager/lib/i18n/shell-copy.ts
 * @purpose Live FA/EN/DE catalogs for manager shell UI (help, tour, punct, daily reports)
 * @safe-to-edit YES
 * @affects features/manager/config, daily-reports page, help/tour panels
 * @depends-on shared/lib/i18n/make-live-copy, features/manager/lib/overview-types
 */

import type { ManagerPeriod } from '@/features/manager/lib/overview-types'
import { getActiveLocale } from '@/shared/lib/i18n/active-locale'
import { makeLiveCopy } from '@/shared/lib/i18n/make-live-copy'
import { pickMessages } from '@/shared/lib/i18n/pick-messages'

export interface ManagerTourCopyStep {
  target: string
  title: string
  body: string
}

const UI_FA = {
  about: (label: string) => `دربارهٔ ${label}`,
  loading: 'در حال بارگذاری…',
  notLoaded: 'داده هنوز بارگذاری نشده است',
  notConnected: 'داده هنوز متصل نشده',
  sectionFailed: 'بارگذاری این بخش ناموفق بود',
} as const
export const MANAGER_UI_COPY = makeLiveCopy({ fa: UI_FA })



const TOUR_FA = {
  stepOf: (index: string, total: string) => `مرحلهٔ ${index} از ${total}`,
  close: 'بستن تور',
  skip: 'رد کردن',
  prev: 'قبلی',
  next: 'بعدی',
  end: 'پایان',
} as const
export const MANAGER_TOUR_COPY = makeLiveCopy({ fa: TOUR_FA })



const TOUR_STEPS_FA = [
  {
    target: 'health',
    title: 'نوار سلامت پروژه',
    body: 'پنج ستون اصلی پروژه — زمان‌بندی، هزینه، ایمنی، کیفیت و مصالح — در یک نگاه. وضعیت کلی سربرگ از بدترین ستون گرفته می‌شود.',
  },
  {
    target: 'kpis',
    title: 'چهار شاخص اصلی',
    body: 'پیشرفت تجمعی در برابر برنامه، انحراف زمانی (روز و SPI)، انحراف هزینه (BAC، EV، AC و CPI) و اقدامات معوق.',
  },
  {
    target: 'pulse',
    title: 'نبض زندهٔ کارگاه',
    body: 'آخرین ثبت گزارش روزانه، انبار، ایمنی و گیت. اگر بخشی عقب مانده باشد، با «ارسال یادآوری» به مسئولش اعلان بفرستید.',
  },
  {
    target: 'alerts',
    title: 'هشدارهای هوشمند',
    body: 'فقط سه هشدار مهم، با حوزه، اثر احتمالی و پیشنهاد سیستم. نوار قرمز یعنی بحران و کهربایی یعنی نیازمند توجه؛ فهرست کامل از پایین همین کارت باز می‌شود.',
  },
  {
    target: 'chart',
    title: 'منحنی S پیشرفت',
    body: 'خط برنامه (PV)، پیشرفت واقعی تأییدشده و ارزش کسب‌شده (EV) از چپ به راست در طول زمان. نقطهٔ «امروز» همان مقادیر کارت‌های بالای صفحه است.',
  },
] as const

export function getManagerTourSteps(): ManagerTourCopyStep[] {
  return pickMessages(getActiveLocale(), {
    fa: TOUR_STEPS_FA as unknown as ManagerTourCopyStep[],
  })
}

/** Array-like live proxy so `.map` / indexing follow the active locale. */
export const MANAGER_TOUR_STEPS: ManagerTourCopyStep[] = new Proxy([] as ManagerTourCopyStep[], {
  get(_target, prop) {
    const steps = getManagerTourSteps()
    const value = Reflect.get(steps, prop)
    return typeof value === 'function' ? value.bind(steps) : value
  },
})

const HELP_FA = {
  title: 'راهنما و تور سیستم',
  subtitle: 'هر آنچه برای خواندن اتاق فرمان لازم دارید',
  close: 'بستن راهنما',
  tablist: 'بخش‌های راهنما',
  tabs: {
    tour: 'تور معرفی',
    glossary: 'اصطلاحات',
    colors: 'رنگ‌ها',
    shortcuts: 'میانبرها',
  },
  tourInteractive: (steps: string) => `تور تعاملی ${steps} مرحله‌ای`,
  tourIntro:
    'هر بخش روی صفحه هایلایت می‌شود و در یک جمله توضیح داده می‌شود. با کلیدهای جهت‌نما هم می‌توانید جابه‌جا شوید.',
  startTour: 'شروع تور',
  glossary: [
    {
      abbr: 'SPI',
      title: 'شاخص عملکرد زمانی',
      name: 'Schedule Performance Index',
      body: 'نشان می‌دهد نسبت به برنامه با چه سرعتی جلو می‌رویم (EV ÷ PV). عدد 1 یعنی دقیقاً طبق برنامه؛ 0.9 یعنی از هر 100 واحد کاری که باید تا امروز انجام می‌شد، 90 واحد انجام شده است. زیر 0.95 کهربایی و زیر 0.85 قرمز می‌شود.',
    },
    {
      abbr: 'CPI',
      title: 'شاخص عملکرد هزینه',
      name: 'Cost Performance Index',
      body: 'نشان می‌دهد در برابر هر تومان هزینه، چقدر کار ارزشمند تحویل گرفته‌ایم (EV ÷ AC). کمتر از 1 یعنی بیش از ارزش کار انجام‌شده خرج کرده‌ایم.',
    },
    {
      abbr: 'EV',
      title: 'ارزش کسب‌شده',
      name: 'Earned Value',
      body: 'ارزش ریالی کاری که واقعاً انجام و تأیید شده است: بودجهٔ هر فعالیت × درصد پیشرفت تأییدشدهٔ آن.',
    },
    {
      abbr: 'AC',
      title: 'هزینهٔ واقعی',
      name: 'Actual Cost',
      body: 'مجموع هزینه‌ای که تا امروز واقعاً پرداخت یا ثبت شده است (اسناد هزینه، صورت‌حساب‌ها و بالاسری).',
    },
    {
      abbr: 'NCR',
      title: 'گزارش عدم انطباق',
      name: 'Non-Conformance Report',
      body: 'وقتی کاری مطابق نقشه، مشخصات فنی یا استاندارد اجرا نشده باشد، NCR ثبت می‌شود. NCR باز یعنی هنوز اصلاح یا تأیید نشده است.',
    },
    {
      abbr: 'PV',
      title: 'ارزش برنامه‌ای',
      name: 'Planned Value',
      body: 'ارزش کاری که طبق برنامهٔ مبنا باید تا امروز انجام می‌شد؛ همان خط «برنامه» در نمودار S.',
    },
    {
      abbr: 'BAC',
      title: 'بودجهٔ کل',
      name: 'Budget at Completion',
      body: 'بودجهٔ مصوب کل پروژه؛ مبنای همهٔ درصدهای ارزشی.',
    },
    {
      abbr: 'SV / CV',
      title: 'انحراف زمانی و هزینه',
      name: 'Schedule / Cost Variance',
      body: 'انحراف زمانی به روز بیان می‌شود (برنامه چه روزی به پیشرفت امروز می‌رسید). انحراف هزینه = EV − AC؛ منفی یعنی بیش‌هزینه.',
    },
  ],
  colors: [
    {
      label: 'پایدار / به‌روز',
      title: 'سبز',
      body: 'شاخص در محدودهٔ مطلوب است یا اطلاعات در بازهٔ مجاز ثبت شده؛ اقدامی لازم نیست.',
    },
    {
      label: 'معوق / نیازمند توجه',
      title: 'زرد (کهربایی)',
      body: 'روند نامطلوب شروع شده یا ثبت اطلاعات از آستانهٔ مجاز عقب افتاده است؛ در روزهای آینده پیگیری کنید یا یادآوری بفرستید.',
    },
    {
      label: 'بحرانی',
      title: 'قرمز',
      body: 'فقط برای خطر جدی یا توقف کارگاه: شناوری منفی، SPI/CPI زیر 0.85، تمام‌شدن مصالح یا NCR بحرانی. نیاز به اقدام فوری دارد.',
    },
    {
      label: 'متصل نشده',
      title: 'خاکستری',
      body: 'دادهٔ این بخش هنوز ثبت یا متصل نشده است. به‌جای صفرِ گمراه‌کننده، «داده هنوز متصل نشده» نمایش داده می‌شود.',
    },
  ],
  colorsNote:
    'کنار هر رنگ، متن و آیکن وضعیت هم آمده تا معنی فقط به رنگ وابسته نباشد. نوار باریک سمت راست کارت‌های هشدار هم همین رنگ‌ها را دارد: قرمز برای بحرانی و کهربایی برای نیازمند توجه.',
  quickLinks: 'دسترسی سریع',
  shortcutsTitle: 'کلیدهای میانبر',
  shortcutOpen: 'باز کردن همین راهنما',
  shortcutClose: 'بستن راهنما، تور یا منوها',
  shortcutTour: 'مرحلهٔ بعد / قبل در تور',
  tipsTitle: 'ترفندها',
  tipHealthLead: 'نوار سلامت',
  tipHealth: ' یا کارت شاخص بزنید تا مستقیم به صفحهٔ جزئیات همان بخش بروید.',
  tipPeriodLead: 'بازهٔ زمانی سربرگ',
  tipPeriod: ' هشدارهای ثبت‌شده در همان بازه را «تازه» علامت می‌زند؛ هشدار فعال هیچ‌وقت پنهان نمی‌شود.',
  tipRefresh: 'داده‌ها هر 5 دقیقه و هنگام بازگشت به این برگه خودکار تازه می‌شوند؛ دکمهٔ همگام‌سازی سربرگ هم فوراً تازه می‌کند.',
  tipInfoLead: 'i',
  tipInfoPrefix: 'آیکن ',
  tipInfo: ' کنار عنوان هر کارت، توضیح منبع داده و نحوهٔ محاسبهٔ آن را نشان می‌دهد.',
  tipOnEach: 'روی هر ستون ',
  unavailableTitle: 'بخش‌هایی که هنوز در منو نیستند:',
  links: {
    alerts: { label: 'همهٔ هشدارها', description: 'فهرست کامل هشدارها با فیلتر حوزه و سطح' },
    background: { label: 'بک‌گراند محاسبات', description: 'فرمول و ریز محاسبهٔ هر عدد داشبورد' },
    store: { label: 'جدول داده‌ها (Store)', description: 'پیشرفت، تعهد هفته و PPC هر فعالیت از منبع مشترک' },
    estimate: { label: 'برآورد و کنترل هزینه', description: 'ارزش قرارداد، BAC، هزینهٔ واقعی و EAC' },
    inbox: { label: 'کارتابل من', description: 'تصمیم‌ها و تأییدهای در انتظار' },
    evm: { label: 'شاخص‌های ارزش کسب‌شده', description: 'جزئیات SPI، CPI و فعالیت‌ها' },
    scheduleIntel: { label: 'تحلیل زمان‌بندی و مسیر بحرانی', description: 'فعالیت‌های بحرانی و شناوری' },
    attendance: { label: 'منابع انسانی و تردد', description: 'حضور و تردد امروز کارگاه' },
    inventory: { label: 'انبار و مصالح', description: 'موجودی و اقلام زیر حداقل' },
    invoices: { label: 'صورت‌وضعیت‌های کارفرما', description: 'ارسال‌شده، در انتظار و پرداخت‌شده' },
  },
} as const



const PUNCT_FA = {
  percent: '٪',
  list: '، ',
  comma: '،',
  dash: ' — ',
  semi: '؛ ',
  colon: ' · ',
} as const
export const MANAGER_PUNCT = makeLiveCopy({ fa: PUNCT_FA })



const DAILY_REPORTS_FA = {
  title: 'گزارش‌های روزانه کارگاه',
  hint: 'تأیید مدیر فعلاً غیرفعال است — سرپرست با «تأیید نهایی و آرشیو» مستقیماً در آرشیو ثبت می‌کند.',
  disabledBanner: 'تأیید مدیر گزارش روزانه فعلاً برداشته شده است.',
  pendingTitle: 'منتظر تأیید شما',
  archiveTitle: 'آرشیو ارسال‌شده‌ها',
  approveCta: 'تأیید گزارش',
  approveOk: 'گزارش تأیید شد',
  approveFailed: 'تأیید گزارش ناموفق بود',
  loadFailed: 'خواندن گزارش‌ها ناموفق بود',
  emptyPending: 'گزارش منتظر تأییدی نیست.',
  emptyArchive: 'هنوز گزارشی ارسال نشده است.',
  statusSubmitted: 'آرشیو شده',
  statusApproved: 'آرشیو شده',
  backToManager: 'بازگشت به داشبورد مدیر',
  selectProject: 'ابتدا پروژه را از بالای صفحه انتخاب کنید.',
  noNote: 'بدون متن یادداشت',
  loading: 'در حال بارگذاری…',
} as const
export const MANAGER_HELP_COPY = makeLiveCopy({ fa: HELP_FA })


export const MANAGER_DAILY_REPORTS_COPY = makeLiveCopy({
  fa: DAILY_REPORTS_FA,
})

const PERIOD_WORDS_FA: Record<ManagerPeriod, { current: string; previous: string }> = {
  today: { current: 'امروز', previous: 'دیروز' },
  week: { current: 'این هفته', previous: 'هفتهٔ قبل' },
  month: { current: 'این ماه', previous: 'ماه قبل' },
}

export const PERIOD_WORDS = makeLiveCopy({
  fa: PERIOD_WORDS_FA,
})

const PERIOD_REPORT_TITLES_FA: Record<ManagerPeriod, string> = {
  today: 'گزارش امروز',
  week: 'گزارش هفتهٔ جاری',
  month: 'گزارش ماه جاری',
}

export const PERIOD_REPORT_TITLES = makeLiveCopy({
  fa: PERIOD_REPORT_TITLES_FA,
})

const DASHBOARD_FA = {
  title: 'داشبورد مدیر پروژه',
  emptyTitle: 'داشبورد مدیر',
  emptyDescription:
    'هنوز پروژه‌ای به شما تخصیص داده نشده است. از ادمین بخواهید شما را به‌عنوان مدیر پروژه روی یک پروژه منصوب کند.',
} as const


export const DASHBOARD_CONFIG = makeLiveCopy({
  fa: DASHBOARD_FA,
})
