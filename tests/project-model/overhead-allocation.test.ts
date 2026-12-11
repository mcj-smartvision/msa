import { describe, expect, it } from 'vitest'
import {
  allocateOverheadMonth,
  type OverheadAllocationInput,
} from '@/shared/lib/project-model/overhead'

function activity(partial: Partial<OverheadAllocationInput>): OverheadAllocationInput {
  return {
    activityId: 'x',
    isLeaf: true,
    weight: 0,
    hasBaseline: true,
    inMonth: true,
    percentStart: 0,
    percentEnd: 0,
    ...partial,
  }
}

describe('allocateOverheadMonth (Cursor spec example)', () => {
  const activities: OverheadAllocationInput[] = [
    activity({ activityId: 'a', weight: 20, percentStart: 10, percentEnd: 25 }),
    activity({ activityId: 'b', weight: 40, percentStart: 30, percentEnd: 40 }),
    activity({ activityId: 'c', weight: 10, percentStart: 50, percentEnd: 20 }),
    activity({ activityId: 'd', isLeaf: false, weight: 70, percentStart: 0, percentEnd: 100 }),
  ]

  it('floors a reversed activity at zero, keeps parents out, and sums exact', () => {
    const rows = allocateOverheadMonth({ monthAmount: 100_000_000, kind: 'actual', activities })
    const byId = new Map(rows.map((r) => [r.activityId, r]))

    expect(byId.has('d')).toBe(false)
    expect(byId.get('a')?.weightedProgress).toBe(3)
    expect(byId.get('b')?.weightedProgress).toBe(4)
    expect(byId.get('c')?.weightedProgress).toBe(-3)
    expect(byId.get('a')?.denominator).toBe(7)
    expect(byId.get('c')?.allocatedAmount).toBe(0)
    expect(byId.get('a')?.allocatedAmount).toBe(42_857_143)
    expect(byId.get('b')?.allocatedAmount).toBe(57_142_857)
    expect(byId.get('b')?.isRoundingRemainder).toBe(true)
    expect(rows.reduce((sum, r) => sum + r.allocatedAmount, 0)).toBe(100_000_000)
  })

  it('creates an unabsorbed project row when the denominator is zero', () => {
    const stalled = [
      activity({ activityId: 'a', weight: 20, percentStart: 10, percentEnd: 10 }),
      activity({
        activityId: 'b',
        weight: 40,
        percentStart: 30,
        percentEnd: 10,
        plannedInMonth: true,
        plannedPercentStart: 30,
        plannedPercentEnd: 40,
      }),
    ]
    const rows = allocateOverheadMonth({ monthAmount: 100_000_000, kind: 'actual', activities: stalled })

    const unabsorbed = rows.find((r) => r.basis === 'unabsorbed')
    expect(unabsorbed).toMatchObject({ activityId: null, allocatedAmount: 100_000_000, kind: 'actual' })

    const fallback = rows.filter((r) => r.basis === 'fallback_planned_no_actual')
    expect(fallback.map((r) => r.activityId)).toEqual(['b'])
    expect(fallback[0]?.allocatedAmount).toBe(100_000_000)
  })

  it('excludes no-baseline activities from Planned but keeps them in Actual', () => {
    const late = activity({
      activityId: 'late',
      weight: 10,
      hasBaseline: false,
      percentStart: 0,
      percentEnd: 50,
    })
    const rows = allocateOverheadMonth({ monthAmount: 1000, kind: 'planned', activities: [late] })
    expect(rows.some((r) => r.activityId === 'late')).toBe(false)
    expect(rows.find((r) => r.basis === 'unabsorbed')).toMatchObject({ allocatedAmount: 1000 })

    const actualRows = allocateOverheadMonth({ monthAmount: 1000, kind: 'actual', activities: [late] })
    expect(actualRows.find((r) => r.activityId === 'late')?.allocatedAmount).toBe(1000)
  })
})
