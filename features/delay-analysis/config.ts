export const DELAY_ANALYSIS_CONFIG = {
  thresholds: {
    cumulativeDelayDays: { green: 15, yellow: 30 },
    thisMonthDelayDays: { green: 5, yellow: 10 },
    criticalDelayedCount: { green: 2, yellow: 5 },
  },
  colors: {
    delay: '#ef4444',
    recovery: '#22c55e',
    plannedRecovery: '#3b82f6',
    trend: '#f97316',
  },
  periodsCount: 6,
} as const
