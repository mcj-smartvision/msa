import type { DelayAnalysis } from '@/features/delay-analysis/types'
import { MOCK_DELAY_ANALYSIS } from '@/features/delay-analysis/lib/mock-delay-data'

export async function loadDelayAnalysis(_projectId?: string | null): Promise<DelayAnalysis> {
  // TODO: replace with real data source
  return MOCK_DELAY_ANALYSIS
}
