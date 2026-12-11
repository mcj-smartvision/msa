import { describe, expect, it } from 'vitest'
import { assignContractValueWeights, contractValueOf } from '@/shared/lib/project-model/weights'
import {
  countWorkdays,
  latestPercentAt,
  manualDailySeries,
  milestoneSeries,
  plannedDailySeries,
  plannedPercentWorkdays,
} from '@/shared/lib/project-model/progress'
import {
  accrueOverheadMonths,
  allocateOverheadByActivity,
  allocateOverheadShares,
} from '@/shared/lib/project-model/overhead'

const evenDays = () => true

describe('weight = quantity × unit price ÷ total', () => {
  it('sums to exactly 100', () => {
    const items = [
      { id: 'a', quantity: 10, unitPrice: 100 },
      { id: 'b', quantity: 5, unitPrice: 300 },
      { id: 'c', quantity: 1, unitPrice: 1000 },
    ]
    const weights = assignContractValueWeights(items)!
    const sum = [...weights.values()].reduce((acc, weight) => acc + weight, 0)
    expect(Math.round(sum * 100) / 100).toBe(100)
    // 1000 / 1500 / 1000 of 3500
    expect(weights.get('a')).toBeCloseTo(28.5714, 3)
    expect(weights.get('b')).toBeCloseTo(42.8571, 3)
    expect(weights.get('c')).toBeCloseTo(28.5714, 3)
  })

  it('returns null with no contract value', () => {
    expect(assignContractValueWeights([{ id: 'a', quantity: 0, unitPrice: 0 }])).toBeNull()
    expect(contractValueOf({ id: 'a', quantity: 3, unitPrice: 0 })).toBe(0)
  })
})

describe('progress from task_progress_updates only', () => {
  const entries = [
    { activityId: 'a', reportDate: '2026-01-01', percentComplete: 10, savedAt: '1' },
    { activityId: 'a', reportDate: '2026-02-01', percentComplete: 30, savedAt: '2' },
    { activityId: 'a', reportDate: '2026-02-01', percentComplete: 32, savedAt: '3' },
  ]

  it('uses the last report of the same day and returns null before the first', () => {
    expect(latestPercentAt('a', entries, '2025-12-31')).toBeNull()
    expect(latestPercentAt('a', entries, '2026-01-15')).toBe(10)
    expect(latestPercentAt('a', entries, '2026-02-10')).toBe(32)
  })
})

describe('planned percent by working days', () => {
  it('a 10-workday activity that passed 4 workdays is 40% today', () => {
    const window = { start: '2026-01-01', finish: '2026-01-14' }
    expect(countWorkdays(window.start, window.finish, evenDays)).toBe(14)
    // 10-day window: 2026-01-01 … 2026-01-10
    const tenDays = { start: '2026-01-01', finish: '2026-01-10' }
    expect(plannedPercentWorkdays(tenDays, '2026-01-04', evenDays)).toBeCloseTo(40, 6)
  })

  it('reaches 100 on the finish day and stops at today for a running activity', () => {
    const tenDays = { start: '2026-01-01', finish: '2026-01-10' }
    const past = plannedDailySeries(tenDays, '2026-01-20', evenDays)
    expect(past.at(-1)).toEqual({ date: '2026-01-10', percent: 100 })
    const running = plannedDailySeries(tenDays, '2026-01-04', evenDays)
    expect(running.at(-1)).toEqual({ date: '2026-01-04', percent: 40 })
  })

  it('milestones are only 0 and 100, on their own dates', () => {
    expect(milestoneSeries({ start: '2026-02-01', finish: '2026-02-01' })).toEqual([
      { date: '2026-02-01', percent: 0 },
      { date: '2026-02-01', percent: 100 },
    ])
  })

  it('manual entry fills working days in a straight line', () => {
    const rows = manualDailySeries({ start: '2026-03-01', finish: '2026-03-04' }, evenDays)
    expect(rows.map((row) => row.percent)).toEqual([25, 50, 75, 100])
  })
})

describe('overhead months', () => {
  const months = [
    { startIso: '2026-01-01', endIso: '2026-01-31', label: 'A', amountToman: 100 },
    { startIso: '2026-02-01', endIso: '2026-02-28', label: 'B', amountToman: null },
    { startIso: '2026-03-01', endIso: '2026-03-31', label: 'C', amountToman: 300 },
    { startIso: '2026-04-01', endIso: '2026-04-30', label: 'D', amountToman: null },
    { startIso: '2026-05-01', endIso: '2026-05-31', label: 'E', amountToman: 900 },
  ]

  it('counts a recorded month in full and estimates a past empty month', () => {
    const accrual = accrueOverheadMonths(months, '2026-04-16')
    // April is the current month on 2026-04-16: 300 × 16 ÷ 30.
    expect(accrual.rows.map((row) => row.amount)).toEqual([100, 100, 300, 160])
    expect(accrual.total).toBe(660)
  })

  it('leaves future months out', () => {
    const accrual = accrueOverheadMonths(months, '2026-03-31')
    expect(accrual.rows.map((row) => row.label)).toEqual(['A', 'B', 'C'])
  })

  it('allocated + unallocated equals the whole overhead', () => {
    const activities = [
      { id: 'a', wbs: '1', name: 'A', plannedWeights: [60, 0], actualWeights: [0, 0] },
      { id: 'b', wbs: '2', name: 'B', plannedWeights: [40, 0], actualWeights: [50, 0] },
    ]
    const result = allocateOverheadByActivity(activities, [1000, 500])
    expect(result.plannedAllocated + result.plannedUnallocated).toBeCloseTo(1500, 6)
    expect(result.actualAllocated + result.actualUnallocated).toBeCloseTo(1500, 6)
    // Month 1 has actual weight, month 2 has none.
    expect(result.actualUnallocated).toBeCloseTo(500, 6)
    expect(result.rows.get('a')!.planned).toBeCloseTo(600, 6)
    expect(result.rows.get('b')!.planned).toBeCloseTo(400, 6)
  })

  it('splits one month by weight without losing a cent', () => {
    const result = allocateOverheadShares(100, [1, 1, 1])
    expect(result.shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 6)
    expect(result.unallocated).toBe(0)
  })
})
