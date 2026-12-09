import { describe, expect, it } from 'vitest'
import {
  bacChangeReasonError,
  bacValueChanged,
  freezeInitialBac,
  validateEstimate,
} from '@/features/manager/lib/cost-estimate'

describe('BAC change control', () => {
  it('a change without a reason is rejected', () => {
    expect(bacChangeReasonError(true, '')).toBe('برای تغییر BAC دلیل را بنویسید')
    expect(bacChangeReasonError(true, '   ')).toBe('برای تغییر BAC دلیل را بنویسید')
    expect(bacChangeReasonError(true, null)).toBe('برای تغییر BAC دلیل را بنویسید')
  })

  it('a change with a reason is accepted', () => {
    expect(bacChangeReasonError(true, 'اصلاح برآورد هزینه')).toBeNull()
  })

  it('no reason is required when BAC is unchanged', () => {
    expect(bacChangeReasonError(false, '')).toBeNull()
  })

  it('clearing BAC (to null) counts as a change and requires a reason', () => {
    expect(bacValueChanged(1_000_000, null)).toBe(true)
    expect(bacChangeReasonError(bacValueChanged(1_000_000, null), '')).not.toBeNull()
  })

  it('BAC unchanged when both values are null', () => {
    expect(bacValueChanged(null, null)).toBe(false)
  })

  it('BAC unchanged when values are equal', () => {
    expect(bacValueChanged(500_000, 500_000)).toBe(false)
  })

  it('BAC changed when values differ', () => {
    expect(bacValueChanged(500_000, 600_000)).toBe(true)
  })

  it('columns missing disables change detection', () => {
    expect(bacValueChanged(100_000, 200_000, false)).toBe(false)
  })

  it('initial BAC stays constant after a change', () => {
    expect(freezeInitialBac(1_000_000, 2_000_000)).toBe(1_000_000)
  })

  it('initial BAC is set on first registration', () => {
    expect(freezeInitialBac(null, 2_000_000)).toBe(2_000_000)
  })

  it('BAC must be greater than zero', () => {
    const zero = validateEstimate({ bacValue: 0 })
    expect(zero.ok).toBe(false)
    if (zero.ok === false) expect(zero.errors.bacValue).toBeDefined()

    const negative = validateEstimate({ bacValue: -10 })
    expect(negative.ok).toBe(false)
    if (negative.ok === false) expect(negative.errors.bacValue).toBeDefined()

    const positive = validateEstimate({ bacValue: 100 })
    expect(positive.ok).toBe(true)
    if (positive.ok) expect(positive.value.bacValue).toBe(100)
  })
})