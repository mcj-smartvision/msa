import type { SupabaseClient } from '@supabase/supabase-js'

export type ProjectProgressSettings = {
  historyReadOnly: boolean
  updatedBy: string | null
  updatedAt: string | null
}

export async function getProjectProgressSettings(
  supabase: SupabaseClient,
  projectId: string
): Promise<ProjectProgressSettings> {
  const { data, error } = await supabase
    .from('project_progress_settings')
    .select('history_read_only, updated_by, updated_at')
    .eq('project_id', projectId)
    .maybeSingle()
  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) {
      return { historyReadOnly: false, updatedBy: null, updatedAt: null }
    }
    throw new Error(error.message)
  }
  if (!data) return { historyReadOnly: false, updatedBy: null, updatedAt: null }
  return {
    historyReadOnly: Boolean((data as Record<string, unknown>).history_read_only),
    updatedBy: ((data as Record<string, unknown>).updated_by as string | null) ?? null,
    updatedAt: ((data as Record<string, unknown>).updated_at as string | null) ?? null,
  }
}

export async function setProjectProgressSettings(
  supabase: SupabaseClient,
  input: { projectId: string; userId: string; historyReadOnly: boolean }
): Promise<void> {
  const now = new Date().toISOString()
  const { error } = await supabase
    .from('project_progress_settings')
    .upsert(
      {
        project_id: input.projectId,
        history_read_only: input.historyReadOnly,
        updated_by: input.userId,
        updated_at: now,
      },
      { onConflict: 'project_id' }
    )
  if (error) throw new Error(error.message)
}
