import type { DelayAnalysis } from '@/features/delay-analysis/types'

export const MOCK_DELAY_ANALYSIS: DelayAnalysis = {
  cumulativeDelayDays: 43,
  thisMonthDelayDays: 9,
  criticalDelayedCount: 4,
  forecastEnd: '1404/11/05',
  baselineEnd: '1404/09/23',
  activities: [
    { id: 'a1', name: 'آرماتوربندی ف faze 2', contractor: 'پیمانکار A', delayDays: 12, onCriticalPath: true, impactDays: 12, rootCause: 'materials', recoveryStatus: 'open' },
    { id: 'a2', name: 'قالب‌بندی دیوارهای برشی', contractor: 'پیمانکار B', delayDays: 8, onCriticalPath: true, impactDays: 8, rootCause: 'equipment', recoveryStatus: 'open' },
    { id: 'a3', name: 'بتن‌ریزی ف faze 1', contractor: 'پیمانکار A', delayDays: 6, onCriticalPath: false, impactDays: 3, rootCause: 'crew', recoveryStatus: 'recovered' },
    { id: 'a4', name: 'نازک‌کاری واحد ۲۰۱', contractor: 'پیمانکار C', delayDays: 5, onCriticalPath: false, impactDays: 2, rootCause: 'materials', recoveryStatus: 'open' },
    { id: 'a5', name: 'نصب در و پنجره', contractor: 'پیمانکار D', delayDays: 4, onCriticalPath: true, impactDays: 4, rootCause: 'equipment', recoveryStatus: 'open' },
    { id: 'a6', name: 'سیم‌کشی برق', contractor: 'پیمانکار E', delayDays: 3, onCriticalPath: false, impactDays: 1, rootCause: 'crew', recoveryStatus: 'recovered' },
    { id: 'a7', name: 'لوله‌کشی مکانیکال', contractor: 'پیمانکار F', delayDays: 3, onCriticalPath: false, impactDays: 1, rootCause: 'weather', recoveryStatus: 'open' },
    { id: 'a8', name: 'رنگ‌آمیزی نما', contractor: 'پیمانکار G', delayDays: 2, onCriticalPath: false, impactDays: 1, rootCause: 'other', recoveryStatus: 'recovered' },
  ],
  periods: [
    { period: 'فروردین', actualDelay: 6, actualRecovery: 2, plannedRecovery: 4 },
    { period: 'اردیبهشت', actualDelay: 9, actualRecovery: 3, plannedRecovery: 5 },
    { period: 'خرداد', actualDelay: 7, actualRecovery: 4, plannedRecovery: 6 },
    { period: 'تیر', actualDelay: 8, actualRecovery: 2, plannedRecovery: 5 },
    { period: 'مرداد', actualDelay: 10, actualRecovery: 5, plannedRecovery: 7 },
    { period: 'شهریور', actualDelay: 5, actualRecovery: 3, plannedRecovery: 4 },
  ],
  trend: [
    { period: 'فروردین', cumulativeDelay: 6 },
    { period: 'اردیبهشت', cumulativeDelay: 13 },
    { period: 'خرداد', cumulativeDelay: 16 },
    { period: 'تیر', cumulativeDelay: 22 },
    { period: 'مرداد', cumulativeDelay: 29 },
    { period: 'شهریور', cumulativeDelay: 43 },
  ],
}
