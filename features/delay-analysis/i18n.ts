export interface DelayAnalysisMessages {
  title: string
  subtitle: string
  cumulativeDelay: string
  thisMonthDelay: string
  criticalDelayed: string
  forecastVsBaseline: string
  daysUnit: string
  daysDiff: string
  chartTitle: string
  chartNote: string
  chartDelay: string
  chartRecovery: string
  chartPlannedRecovery: string
  tooltipDays: string
  tableTitle: string
  colName: string
  colContractor: string
  colDelayDays: string
  colCritical: string
  colImpact: string
  colRootCause: string
  colRecovery: string
  colStatus: string
  yes: string
  no: string
  open: string
  recovered: string
  rootCauseMaterials: string
  rootCauseEquipment: string
  rootCauseCrew: string
  rootCauseWeather: string
  rootCauseOther: string
  trendTitle: string
  sampleBadge: string
  sortHint: string
}

export const DELAY_ANALYSIS_COPY: Record<'fa' | 'en', DelayAnalysisMessages> = {
  fa: {
    title: 'تحلیل تأخیرات',
    subtitle: 'شاخص‌های تأخیر پروژه (دادهٔ نمونه)',
    cumulativeDelay: 'تأخیر تجمعی',
    thisMonthDelay: 'تأخیر این ماه',
    criticalDelayed: 'فعالیت‌های بحرانیِ تأخیری',
    forecastVsBaseline: 'پیش‌بینی پایان / مبنا',
    daysUnit: 'روز',
    daysDiff: 'اختلاف',
    chartTitle: 'اثر تأخیرات به‌تفکیک دوره (ماهانه)',
    chartNote: 'آبی یعنی جبران روی کاغذ، نه پیشرفت واقعی',
    chartDelay: 'تأخیر واقعی کارگاه',
    chartRecovery: 'جبران واقعی',
    chartPlannedRecovery: 'جبران برنامه‌ای (محقق‌نشده)',
    tooltipDays: 'روز',
    tableTitle: 'فعالیت‌های پراثر',
    colName: 'نام فعالیت',
    colContractor: 'پیمانکار',
    colDelayDays: 'روز تأخیر',
    colCritical: 'روی مسیر بحرانی؟',
    colImpact: 'اثر روی پایان (روز)',
    colRootCause: 'علت ریشه‌ای',
    colRecovery: 'وضعیت جبران',
    colStatus: 'وضعیت',
    yes: 'بله',
    no: 'خیر',
    open: 'باز',
    recovered: 'جبران‌شده',
    rootCauseMaterials: 'مصالح',
    rootCauseEquipment: 'تجهیزات',
    rootCauseCrew: 'اکیپ',
    rootCauseWeather: 'جوی',
    rootCauseOther: 'سایر',
    trendTitle: 'روند تأخیر تجمعی (۶ ماه گذشته)',
    sampleBadge: 'دادهٔ نمونه',
    sortHint: 'برای مرتب‌سازی روی عنوان ستون کلیک کنید',
  },
  en: {
    title: 'Delay Analysis',
    subtitle: 'Project delay indicators (sample data)',
    cumulativeDelay: 'Cumulative delay',
    thisMonthDelay: 'This month delay',
    criticalDelayed: 'Critical delayed activities',
    forecastVsBaseline: 'Forecast finish / Baseline',
    daysUnit: 'days',
    daysDiff: 'diff',
    chartTitle: 'Delay impact by period (monthly)',
    chartNote: 'Blue means recovery on paper, not real progress',
    chartDelay: 'Actual site delay',
    chartRecovery: 'Actual recovery',
    chartPlannedRecovery: 'Planned recovery (not achieved)',
    tooltipDays: 'days',
    tableTitle: 'High-impact activities',
    colName: 'Activity',
    colContractor: 'Contractor',
    colDelayDays: 'Delay days',
    colCritical: 'On critical path?',
    colImpact: 'Impact on finish (days)',
    colRootCause: 'Root cause',
    colRecovery: 'Recovery status',
    colStatus: 'Status',
    yes: 'Yes',
    no: 'No',
    open: 'Open',
    recovered: 'Recovered',
    rootCauseMaterials: 'Materials',
    rootCauseEquipment: 'Equipment',
    rootCauseCrew: 'Crew',
    rootCauseWeather: 'Weather',
    rootCauseOther: 'Other',
    trendTitle: 'Cumulative delay trend (last 6 months)',
    sampleBadge: 'Sample data',
    sortHint: 'Click a column header to sort',
  },
}
