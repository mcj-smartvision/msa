import { describe, expect, it } from 'vitest'
import { resolveActivityBudgets, withManualBac, type EvmMetrics } from '@/features/evm/lib/metrics'

describe('activity budgets — contract value only', () => {
  it('uses quantity × unit price and never the schedule «هزینه» column', () => {
    // The schedule's cost column (project_tasks.cost) is not a BAC source any more.
    const items = [
      { mspCost: 550, contractValue: 100, weight: 11 },
      { mspCost: 400, contractValue: 60, weight: 6 },
    ]
    const { basis, budgets } = resolveActivityBudgets(items, 5000)
    expect(basis).toBe('contract_value')
    expect(budgets).toEqual([100, 60])
  })

  it('falls back to the project budget by weight when nothing is priced', () => {
    expect(resolveActivityBudgets([{ contractValue: 40, weight: 1 }], 1000)).toEqual({ basis: 'contract_value', budgets: [40] })
    expect(
      resolveActivityBudgets(
        [
          { contractValue: 0, weight: 3 },
          { contractValue: 0, weight: 1 },
        ],
        1000
      )
    ).toEqual({ basis: 'weighted_project_budget', budgets: [750, 250] })
  })
})

describe('withManualBac — the manual BAC is the only budget source', () => {
  const base = {
    asOf: '2026-01-31',
    budgetBasis: 'contract_value',
    progressBasis: 'schedule_weight',
    bac: 100,
    pv: 10,
    ev: 20,
    evAmount: 20,
    ac: 25,
    sv: 10,
    cv: -5,
    spi: 1,
    cpi: 0.8,
    plannedPercent: 50,
    earnedPercent: 60,
    totalWeight: 100,
    acBySource: { expense: 25, vendor_bill: 0, overhead: 0 },
    activityCount: 2,
  } as EvmMetrics

  it('builds PV, EV, CPI and CV from the manual value', () => {
    const m = withManualBac(base, 38_000_000_000)
    expect(m.budgetBasis).toBe('manual_bac')
    expect(m.bac).toBe(38_000_000_000)
    expect(m.pv).toBeCloseTo(19_000_000_000, 6)
    expect(m.ev).toBeCloseTo(22_800_000_000, 6)
    expect(m.evAmount).toBeCloseTo(22_800_000_000, 6)
    expect(m.cv).toBeCloseTo(22_800_000_000 - 25, 6)
    expect(m.cpi).toBeCloseTo(22_800_000_000 / 25, 6)
  })

  it('shows no budget when BAC has not been entered', () => {
    for (const empty of [null, undefined, 0, Number.NaN]) {
      const m = withManualBac(base, empty as number | null | undefined)
      expect(m.budgetBasis).toBe('none')
      expect(m.bac).toBe(0)
      expect(m.pv).toBe(0)
      expect(m.ev).toBe(0)
      expect(m.evAmount).toBe(0)
      expect(m.cpi).toBeNull()
    }
  })
})
