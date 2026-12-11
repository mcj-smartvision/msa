import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { loadMemberPositionKeys, requireUser } from '@/features/site-ops/lib/auth'
import { SiteOpsError } from '@/features/site-ops/domain/errors'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { assertManagerAccess } from '@/features/manager/lib/access'

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' }

export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) throw new SiteOpsError('VALIDATION', 'projectId is required')

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertManagerAccess(supabase, user.id, projectId)
    const admin = await isSystemAdmin(supabase, user.id)
    const keys = await loadMemberPositionKeys(supabase, user.id, projectId)
    const canEdit = admin || keys.includes('project_manager')
    if (!canEdit) throw new SiteOpsError('FORBIDDEN', 'Only the project manager may view BAC history')

    const service = createServiceClient()
    const { data, error } = await service
      .from('project_bac_history')
      .select('id, old_value, new_value, reason, changed_by, changed_at')
      .eq('project_id', projectId)
      .order('changed_at', { ascending: false })
      .limit(50)

    if (error) {
      if (/does not exist|schema cache|Could not find/i.test(error.message)) {
        return NextResponse.json({ items: [], tableMissing: true }, { headers: NO_STORE })
      }
      throw new SiteOpsError('VALIDATION', error.message)
    }

    const rows = (data ?? []) as Array<Record<string, unknown>>
    const userIds = [...new Set(rows.map((r) => (r.changed_by == null ? null : String(r.changed_by))).filter((id): id is string => !!id))]
    const names = new Map<string, string>()
    if (userIds.length > 0) {
      const { data: profiles } = await service
        .from('profiles')
        .select('id, full_name, name, email')
        .in('id', userIds)
      for (const p of (profiles ?? []) as Array<Record<string, unknown>>) {
        const label = p.full_name ?? p.name ?? p.email
        if (label != null) names.set(String(p.id), String(label))
      }
    }

    const items = rows.map((r) => ({
      id: String(r.id),
      oldValue: r.old_value == null ? null : Number(r.old_value),
      newValue: Number(r.new_value),
      reason: String(r.reason ?? ''),
      changedBy: r.changed_by == null ? null : String(r.changed_by),
      changedByName: r.changed_by == null ? null : names.get(String(r.changed_by)) ?? null,
      changedAt: r.changed_at == null ? null : String(r.changed_at),
    }))

    return NextResponse.json({ items, tableMissing: false }, { headers: NO_STORE })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'error'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
