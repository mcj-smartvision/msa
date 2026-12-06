export type DelayRootCause = 'materials' | 'equipment' | 'crew' | 'weather' | 'other'

export type DelayRecoveryStatus = 'open' | 'recovered'

export type DelayActivity = {
  id: string
  name: string
  contractor: string
  delayDays: number
  onCriticalPath: boolean
  impactDays: number
  rootCause: DelayRootCause
  recoveryStatus: DelayRecoveryStatus
}

export type DelayPeriod = {
  period: string
  actualDelay: number
  actualRecovery: number
  plannedRecovery: number
}

export type DelayTrendPoint = {
  period: string
  cumulativeDelay: number
}

export type DelayAnalysis = {
  cumulativeDelayDays: number
  thisMonthDelayDays: number
  criticalDelayedCount: number
  forecastEnd: string
  baselineEnd: string
  activities: DelayActivity[]
  periods: DelayPeriod[]
  trend: DelayTrendPoint[]
}
