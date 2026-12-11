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
