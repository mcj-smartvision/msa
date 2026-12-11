/**
 * @file shared/lib/project-model/overhead.ts
 * @purpose منطق دامنه — مدل مشترک فعالیت، وزن و پیشرفت پروژه (overhead)
 * @safe-to-edit YES
 * @affects سهم بالاسری و هزینهٔ واقعی
 * @depends-on nothing
 */

/**
 * Overhead rules (one place for pages 3 and 4):
 * - A month with a recorded amount counts in full, in the past and in the current month.
 * - A past month with no amount is estimated at the last recorded amount before it.
 * - The current month with no amount is estimated: last recorded amount × past days ÷ days of month.
 * - Months after today are not counted.
 * - A month with no recorded amount and no earlier recorded month is unknown (0) and reported as such.
 */

const DAY_MS = 86_400_000

export type OverheadMonth = {
  startIso: string
  endIso: string
  label: string
  /** null = no amount recorded (different from a recorded 0). */
  amountToman: number | null
}

export type OverheadAccrualKind = 'recorded' | 'estimated'

export type OverheadAccrualRow = {
  label: string
  startIso: string
  amount: number
  kind: OverheadAccrualKind
}

export type OverheadAccrual = {
  recorded: number
  estimated: number
  total: number
  rows: OverheadAccrualRow[]
}

function dayCount(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`)
  const end = Date.parse(`${endIso}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0
  return Math.round((end - start) / DAY_MS) + 1
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function hasAmount(month: OverheadMonth): boolean {
  return month.amountToman != null && Number.isFinite(month.amountToman) && month.amountToman > 0
}

/** Overhead of each month up to today, with the estimate rule applied. */
export function accrueOverheadMonths(months: OverheadMonth[], todayIso: string): OverheadAccrual {
  const today = String(todayIso).slice(0, 10)
  const ordered = [...months]
    .filter((month) => month.startIso && month.endIso)
    .sort((a, b) => a.startIso.localeCompare(b.startIso))

  const rows: OverheadAccrualRow[] = []
  let lastRecorded: number | null = null

  for (const month of ordered) {
    if (month.startIso > today) continue

    if (hasAmount(month)) {
      const amount = Number(month.amountToman)
      lastRecorded = amount
      rows.push({ label: month.label, startIso: month.startIso, amount: roundMoney(amount), kind: 'recorded' })
      continue
    }

    if (lastRecorded == null) {
      rows.push({ label: month.label, startIso: month.startIso, amount: 0, kind: 'estimated' })
      continue
    }

    const isCurrent = month.startIso <= today && today <= month.endIso
    if (isCurrent) {
      const length = dayCount(month.startIso, month.endIso) || 1
      const passed = Math.min(length, dayCount(month.startIso, today))
      rows.push({
        label: month.label,
        startIso: month.startIso,
        amount: roundMoney((lastRecorded * passed) / length),
        kind: 'estimated',
      })
    } else {
      rows.push({
        label: month.label,
        startIso: month.startIso,
        amount: roundMoney(lastRecorded),
        kind: 'estimated',
      })
    }
  }

  const recorded = roundMoney(
    rows.filter((row) => row.kind === 'recorded').reduce((sum, row) => sum + row.amount, 0)
  )
  const estimated = roundMoney(
    rows.filter((row) => row.kind === 'estimated').reduce((sum, row) => sum + row.amount, 0)
  )
  return { recorded, estimated, total: roundMoney(recorded + estimated), rows }
}

/** Overhead amounts per schedule month, using the accrual rule. Key = month start ISO. */
export function accruedOverheadByMonth(
  months: OverheadMonth[],
  todayIso: string
): Map<string, number> {
  return new Map(
    accrueOverheadMonths(months, todayIso).rows.map((row) => [row.startIso, row.amount])
  )
}

/**
 * Split one month's overhead by weight. The last weighted part absorbs rounding drift.
 * When the parts sum to 0 nothing can be allocated: the whole amount is unallocated.
 */
export function allocateOverheadShares(
  cost: number,
  parts: number[]
): { shares: number[]; unallocated: number } {
  const total = parts.reduce((sum, part) => sum + (Number.isFinite(part) && part > 0 ? part : 0), 0)
  if (!Number.isFinite(cost) || cost === 0) return { shares: parts.map(() => 0), unallocated: 0 }
  if (!(total > 0)) return { shares: parts.map(() => 0), unallocated: roundMoney(cost) }

  const shares = parts.map((part) =>
    roundMoney(cost * ((Number.isFinite(part) && part > 0 ? part : 0) / total))
  )
  const drift = roundMoney(cost - shares.reduce((sum, share) => sum + share, 0))
  if (drift !== 0) {
    let index = shares.length - 1
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (parts[i]! > 0) {
        index = i
        break
      }
    }
    shares[index] = roundMoney((shares[index] ?? 0) + drift)
  }
  return { shares, unallocated: 0 }
}

export type OverheadActivity = {
  id: string
  wbs: string | null
  name: string
  /** Weight × planned share of each month (percent points). */
  plannedWeights: number[]
  /** Weight × earned share of each month (percent points). */
  actualWeights: number[]
}

export type OverheadActivityAllocation = {
  id: string
  planned: number
  actual: number
  difference: number
}

export type OverheadAllocationResult = {
  rows: Map<string, OverheadActivityAllocation>
  plannedTotal: number
  actualTotal: number
  plannedAllocated: number
  actualAllocated: number
  /** Planned overhead with no earned weight to allocate against. */
  plannedUnallocated: number
  actualUnallocated: number
}

/**
 * Month by month: overhead × activity share of that month's obtained weight.
 * Planned uses the baseline weight, actual uses reported progress.
 */
export function allocateOverheadByActivity(
  activities: OverheadActivity[],
  monthCosts: number[]
): OverheadAllocationResult {
  const rows = new Map<string, OverheadActivityAllocation>(
    activities.map((activity) => [activity.id, { id: activity.id, planned: 0, actual: 0, difference: 0 }])
  )
  let plannedTotal = 0
  let actualTotal = 0
  let plannedAllocated = 0
  let actualAllocated = 0
  let plannedUnallocated = 0
  let actualUnallocated = 0

  monthCosts.forEach((cost, index) => {
    const amount = Number.isFinite(cost) ? cost : 0
    plannedTotal += amount
    actualTotal += amount

    const plannedParts = activities.map((activity) => activity.plannedWeights[index] ?? 0)
    const actualParts = activities.map((activity) => activity.actualWeights[index] ?? 0)

    const planned = allocateOverheadShares(amount, plannedParts)
    const actual = allocateOverheadShares(amount, actualParts)

    plannedAllocated += amount - planned.unallocated
    actualAllocated += amount - actual.unallocated
    plannedUnallocated += planned.unallocated
    actualUnallocated += actual.unallocated

    activities.forEach((activity, activityIndex) => {
      const row = rows.get(activity.id)!
      row.planned = roundMoney(row.planned + (planned.shares[activityIndex] ?? 0))
      row.actual = roundMoney(row.actual + (actual.shares[activityIndex] ?? 0))
    })
  })

  for (const row of rows.values()) row.difference = roundMoney(row.actual - row.planned)

  return {
    rows,
    plannedTotal: roundMoney(plannedTotal),
    actualTotal: roundMoney(actualTotal),
    plannedAllocated: roundMoney(plannedAllocated),
    actualAllocated: roundMoney(actualAllocated),
    plannedUnallocated: roundMoney(plannedUnallocated),
    actualUnallocated: roundMoney(actualUnallocated),
  }
}

// ---------------------------------------------------------------------------
// Stored allocation engine (one month, one basis)
// ---------------------------------------------------------------------------

/** How a month's overhead was split. `actual`/`planned` are the real bases;
 * `fallback_planned_no_actual` is a display-only planned split used when a
 * month has no earned weight; `unabsorbed` is the project-level record that
 * carries the whole month when nothing earned. */
export type OverheadAllocationBasis =
  | 'actual'
  | 'planned'
  | 'fallback_planned_no_actual'
  | 'unabsorbed'

export type OverheadAllocationKind = 'actual' | 'planned'

export type OverheadAllocationInput = {
  activityId: string
  /** Only leaf activities enter any denominator; parents never get a row. */
  isLeaf: boolean
  /** Weight snapshot at calculation time (percent points, contract-value share). */
  weight: number
  /** False when the activity joined after the baseline was frozen: excluded from Planned. */
  hasBaseline: boolean
  /** Does the activity's window overlap the month on this basis? */
  inMonth: boolean
  /** Cumulative percent at month start / month end on this basis; delta = end − start. */
  percentStart: number
  percentEnd: number
  /** Planned split used only for the zero-actual fallback display. */
  plannedInMonth?: boolean
  plannedPercentStart?: number
  plannedPercentEnd?: number
}

export type OverheadAllocationRow = {
  activityId: string | null
  basis: OverheadAllocationBasis
  kind: OverheadAllocationKind
  weight: number
  deltaPercent: number
  weightedProgress: number
  denominator: number
  shareRatio: number
  allocatedAmount: number
  monthAmount: number
  percentStart: number
  percentEnd: number
  isRoundingRemainder: boolean
  note: string | null
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

/**
 * Split one month's overhead between eligible leaf activities.
 *
 * - weightedProgress = weight × deltaPercent ÷ 100, kept raw (may be negative).
 * - The denominator floors each weighted progress at zero, so a reversed
 *   activity earns nothing (not even a negative share) but keeps its row.
 * - Shares are whole Toman; the largest part takes the rounding remainder so
 *   the rows always sum exactly to the month amount.
 * - A month whose denominator is zero is unabsorbed at project level. On the
 *   actual basis a planned fallback split is also returned for display; it is
 *   flagged `fallback_planned_no_actual` and never counted as allocated.
 */
export function allocateOverheadMonth(input: {
  monthAmount: number
  kind: OverheadAllocationKind
  activities: OverheadAllocationInput[]
}): OverheadAllocationRow[] {
  const amount = Number.isFinite(input.monthAmount) ? Math.round(Math.max(0, input.monthAmount)) : 0
  const kind = input.kind

  const parts = input.activities
    .filter((a) => a.isLeaf && a.inMonth && (kind === 'actual' || a.hasBaseline))
    .map((a) => {
      const delta = round4(a.percentEnd - a.percentStart)
      return { activity: a, delta, weighted: round4((a.weight * delta) / 100) }
    })
  const denominator = round4(parts.reduce((sum, p) => sum + Math.max(0, p.weighted), 0))

  const rows: OverheadAllocationRow[] = parts.map((p) => ({
    activityId: p.activity.activityId,
    basis: kind,
    kind,
    weight: round4(p.activity.weight),
    deltaPercent: p.delta,
    weightedProgress: p.weighted,
    denominator,
    shareRatio: 0,
    allocatedAmount: 0,
    monthAmount: amount,
    percentStart: round4(p.activity.percentStart),
    percentEnd: round4(p.activity.percentEnd),
    isRoundingRemainder: false,
    note: null,
  }))

  if (amount <= 0) return rows

  if (!(denominator > 0)) {
    rows.push({
      activityId: null,
      basis: 'unabsorbed',
      kind,
      weight: 0,
      deltaPercent: 0,
      weightedProgress: 0,
      denominator: 0,
      shareRatio: 1,
      allocatedAmount: amount,
      monthAmount: amount,
      percentStart: 0,
      percentEnd: 0,
      isRoundingRemainder: false,
      note: `unabsorbed:${kind}`,
    })
    if (kind === 'actual') rows.push(...fallbackRows(input, amount))
    return rows
  }

  const floored = parts.map((p) => Math.max(0, p.weighted))
  let largest = 0
  floored.forEach((value, index) => {
    if (value > floored[largest]!) largest = index
  })
  let roundedSum = 0
  const shares = floored.map((value) => {
    const share = Math.round((amount * value) / denominator)
    roundedSum += share
    return share
  })
  shares[largest] = (shares[largest] ?? 0) + (amount - roundedSum)
  rows.forEach((row, index) => {
    row.shareRatio = denominator > 0 ? round4(floored[index]! / denominator) : 0
    row.allocatedAmount = shares[index] ?? 0
    row.isRoundingRemainder = index === largest && floored[index]! > 0
  })
  return rows
}

/** Planned-only split shown (flagged) when a month earned nothing. */
function fallbackRows(
  input: { activities: OverheadAllocationInput[] },
  amount: number
): OverheadAllocationRow[] {
  const parts = input.activities
    .filter((a) => a.isLeaf && a.hasBaseline && a.plannedInMonth)
    .map((a) => {
      const start = a.plannedPercentStart ?? 0
      const end = a.plannedPercentEnd ?? 0
      const delta = round4(end - start)
      return { activity: a, delta, weighted: round4((a.weight * delta) / 100), start, end }
    })
  const denominator = round4(parts.reduce((sum, p) => sum + Math.max(0, p.weighted), 0))
  if (!(denominator > 0)) return []

  const floored = parts.map((p) => Math.max(0, p.weighted))
  let largest = 0
  floored.forEach((value, index) => {
    if (value > floored[largest]!) largest = index
  })
  let roundedSum = 0
  const shares = floored.map((value) => {
    const share = Math.round((amount * value) / denominator)
    roundedSum += share
    return share
  })
  shares[largest] = (shares[largest] ?? 0) + (amount - roundedSum)
  return parts.map((p, index) => ({
    activityId: p.activity.activityId,
    basis: 'fallback_planned_no_actual' as const,
    kind: 'actual' as const,
    weight: round4(p.activity.weight),
    deltaPercent: p.delta,
    weightedProgress: p.weighted,
    denominator,
    shareRatio: round4(floored[index]! / denominator),
    allocatedAmount: shares[index] ?? 0,
    monthAmount: amount,
    percentStart: round4(p.start),
    percentEnd: round4(p.end),
    isRoundingRemainder: index === largest && floored[index]! > 0,
    note: null,
  }))
}
