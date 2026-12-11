import { describe, expect, it } from 'vitest'
import { pickStoredTraceRows, hasActualRuleMarker } from '@/features/finance/lib/overhead-by-activity'

const row = (over: Record<string, unknown>) => ({
  activity_id: 'a',
  period_month: '2026-11-22',
  kind: 'actual',
  basis: 'actual',
  weight: 10,
  delta_percent: 100,
  weighted_progress: 10,
  denominator: 10,
  share_ratio: 1,
  allocated_amount: 500,
  percent_start: 0,
  percent_end: 100,
  note: null,
  ...over,
})

describe('stored actual batch preference', () => {
  it('recognizes the corrected-rule marker', () => {
    expect(hasActualRuleMarker('actual-rule:v2 · سلام')).toBe(true)
    expect(hasActualRuleMarker('قدیمی')).toBe(false)
  })

  it('keeps the marked row over a later unmarked row', () => {
    const marked = row({ allocated_amount: 700, note: 'actual-rule:v2' })
    const laterOld = row({ allocated_amount: 900, note: null })
    const planned = row({ kind: 'planned', basis: 'planned', allocated_amount: 300 })
    const picked = pickStoredTraceRows([marked, laterOld, planned])
    expect(picked.get('a|2026-11-22|actual')?.allocated_amount).toBe(700)
    expect(picked.get('a|2026-11-22|planned')?.allocated_amount).toBe(300)
  })

  it('newest unmarked row wins when no marker exists', () => {
    const picked = pickStoredTraceRows([row({ allocated_amount: 100 }), row({ allocated_amount: 200 })])
    expect(picked.get('a|2026-11-22|actual')?.allocated_amount).toBe(200)
  })
})
