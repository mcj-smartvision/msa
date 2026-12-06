export type DelayActivity = {
  id: string
  name: string
  wbs?: string
  plannedFinish: string
  forecastFinish: string
  delayDays: number
  totalFloatDays?: number
  critical?: boolean
}

export type DelayPeriod = {
  period: string
  planned: number
  actual: number
  forecast: number
}

export type DelayAnalysis = {
  cumulativeDelayDays: number
  thisMonthDelayDays: number
  criticalDelayedCount: number
  forecastEnd: string
  baselineEnd: string
  activities: DelayActivity[]
  periods: DelayPeriod[]
}
