/**
 * Renames export const X_COPY = { ... } as const
 * to const X_FA = { ... }
 * and appends makeLiveCopy exports that pull EN from panels-en.ts (de falls back to en).
 */
import fs from 'fs'

const path = 'features/manager/lib/ui-copy.ts'
let s = fs.readFileSync(path, 'utf8')

const names = [
  'PERIOD',
  'CHART',
  'DAILY',
  'FRONTS',
  'INBOX',
  'CUMULATIVE',
  'COST_PERF',
  'ESTIMATE',
  'WEEKLY',
  'WEEKLY_HELP',
  'BACKGROUND',
]

for (const n of names) {
  s = s.replace(`export const ${n}_COPY = {`, `const ${n}_FA = {`)
}

// Ensure makeLiveCopy + EN imports exist
if (!s.includes('makeLiveCopy')) {
  s = s.replace(
    `import { SECTIONS_EN } from '@/features/manager/lib/i18n/sections-en'`,
    `import { SECTIONS_EN } from '@/features/manager/lib/i18n/sections-en'\nimport { makeLiveCopy } from '@/shared/lib/i18n/make-live-copy'\nimport {\n  PERIOD_EN,\n  CHART_EN,\n  DAILY_EN,\n  FRONTS_EN,\n  INBOX_EN,\n  CUMULATIVE_EN,\n  COST_PERF_EN,\n  ESTIMATE_EN,\n  WEEKLY_EN,\n  WEEKLY_HELP_EN,\n  BACKGROUND_EN,\n} from '@/features/manager/lib/i18n/panels-en'`
  )
}

const footer = `

export const PERIOD_COPY = makeLiveCopy({ fa: PERIOD_FA, en: PERIOD_EN as typeof PERIOD_FA })
export const CHART_COPY = makeLiveCopy({ fa: CHART_FA, en: CHART_EN as typeof CHART_FA })
export const DAILY_COPY = makeLiveCopy({ fa: DAILY_FA, en: DAILY_EN as typeof DAILY_FA })
export const FRONTS_COPY = makeLiveCopy({ fa: FRONTS_FA, en: FRONTS_EN as typeof FRONTS_FA })
export const INBOX_COPY = makeLiveCopy({ fa: INBOX_FA, en: INBOX_EN as typeof INBOX_FA })
export const CUMULATIVE_COPY = makeLiveCopy({ fa: CUMULATIVE_FA, en: CUMULATIVE_EN as typeof CUMULATIVE_FA })
export const COST_PERF_COPY = makeLiveCopy({ fa: COST_PERF_FA, en: COST_PERF_EN as typeof COST_PERF_FA })
export const ESTIMATE_COPY = makeLiveCopy({ fa: ESTIMATE_FA, en: ESTIMATE_EN as typeof ESTIMATE_FA })
export const WEEKLY_COPY = makeLiveCopy({ fa: WEEKLY_FA, en: WEEKLY_EN as typeof WEEKLY_FA })
export const WEEKLY_HELP_COPY = makeLiveCopy({ fa: WEEKLY_HELP_FA, en: WEEKLY_HELP_EN as typeof WEEKLY_HELP_FA })
export const BACKGROUND_COPY = makeLiveCopy({ fa: BACKGROUND_FA, en: BACKGROUND_EN as typeof BACKGROUND_FA })
`

if (!s.includes('export const PERIOD_COPY = makeLiveCopy')) {
  s = s.trimEnd() + footer
}

fs.writeFileSync(path, s)
console.log('wired ui-copy exports')
