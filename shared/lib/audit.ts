import type { SupabaseClient } from '@supabase/supabase-js'

export interface AuditEntry {
  action: string
  entityType: string
  entityId: string
  projectId?: string | null
}

/**
 * Best-effort audit log write for the currently authenticated user.
 * Never throws; failures are swallowed so business flows are unaffected.
 */
export async function logAudit(supabase: SupabaseClient, entry: AuditEntry): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('audit_logs').insert({
      user_id: user.id,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      project_id: entry.projectId ?? null,
    })
  } catch {
    // best-effort; ignore
  }
}