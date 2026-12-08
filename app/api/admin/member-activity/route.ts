/**
 * @file app/api/admin/member-activity/route.ts
 * @purpose ماژول — مسیرها و layout (route)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, features/admin/lib/access, shared/lib/supabase/service, shared/types/admin
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { createServiceClient } from '@/shared/lib/supabase/service'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = await isSystemAdmin(supabase, user.id)
  if (!admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const userId = request.nextUrl.searchParams.get('userId')
  if (!userId) {
    return NextResponse.json({ error: 'userId is required' }, { status: 400 })
  }

  try {
    const service = createServiceClient()

    let lastSignInAt: string | null = null
    let createdAt: string | null = null
    try {
      const { data, error } = await service.auth.admin.getUserById(userId)
      if (!error && data?.user) {
        lastSignInAt = data.user.last_sign_in_at ?? null
        createdAt = data.user.created_at ?? null
      }
    } catch {
      // ignore
    }

    // Audit log entries (best-effort; table may not exist in all deployments)
    let entries: Array<{
      id: string
      action: string
      entityType: string | null
      entityId: string | null
      projectId: string | null
      createdAt: string
    }> = []
    try {
      const { data, error } = await service
        .from('audit_logs')
        .select('id, action, entity_type, entity_id, project_id, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50)

      if (!error && Array.isArray(data)) {
        entries = data.map((row: Record<string, unknown>) => ({
          id: String(row.id),
          action: String(row.action ?? ''),
          entityType: row.entity_type ? String(row.entity_type) : null,
          entityId: row.entity_id ? String(row.entity_id) : null,
          projectId: row.project_id ? String(row.project_id) : null,
          createdAt: String(row.created_at ?? ''),
        }))
      }
    } catch {
      // ignore
    }

    return NextResponse.json({ userId, lastSignInAt, createdAt, entries })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Activity unavailable' },
      { status: 500 }
    )
  }
}