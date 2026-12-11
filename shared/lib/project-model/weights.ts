/**
 * @file shared/lib/project-model/weights.ts
 * @purpose منطق دامنه — مدل مشترک فعالیت، وزن و پیشرفت پروژه (weights)
 * @safe-to-edit YES
 * @affects وزن فعالیت‌ها در همهٔ صفحه‌ها
 * @depends-on nothing
 */

/**
 * One weight rule for the whole app: an activity's weight is its contract value divided by the
 * contract value of all activities, in percent points that sum to 100.
 *
 *   weight_i = quantity_i × unit_price_i ÷ Σ(quantity × unit_price) × 100
 *
 * The last weighted row absorbs rounding drift so the sum is exactly 100.
 */

export const WEIGHT_TOTAL = 100

export type WeightSource = {
  id: string
  quantity?: number | null
  unitPrice?: number | null
}

function positive(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(Number(value))) return 0
  return Math.max(0, Number(value))
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

export function contractValueOf(item: WeightSource): number {
  return positive(item.quantity) * positive(item.unitPrice)
}

/**
 * Weight of every row, in percent points. Rows without a contract value get 0.
 * Returns null when no row has a contract value, so the caller can fall back to stored weights.
 */
export function assignContractValueWeights(items: WeightSource[]): Map<string, number> | null {
  const values = items.map(contractValueOf)
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!(total > 0)) return null

  const weights = items.map((item, index) => round4((values[index]! / total) * WEIGHT_TOTAL))
  const sum = round4(weights.reduce((acc, weight) => acc + weight, 0))
  const drift = round4(WEIGHT_TOTAL - sum)
  if (drift !== 0) {
    let last = -1
    for (let i = weights.length - 1; i >= 0; i -= 1) {
      if (values[i]! > 0) {
        last = i
        break
      }
    }
    if (last >= 0) weights[last] = round4(weights[last]! + drift)
  }

  return new Map(items.map((item, index) => [item.id, weights[index]!]))
}
