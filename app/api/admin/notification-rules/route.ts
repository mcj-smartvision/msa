/**
 * @file app/api/admin/notification-rules/route.ts
 * @purpose مدیریت قوانین اعلان (رویداد → سمت → پروژه)
 * @safe-to-edit CAREFUL
 * @affects قوانین اعلان
 * @depends-on features/notifications/lib/access
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { getAdminUser } from '@/features/notifications/lib/access'
import { NOTIFICATION_ROLES } from '@/features/notifications/lib/config'

export async function GET() {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const service = createServiceClient()
    const [{ data: rules }, { data: projects }] = await Promise.all([
      service
        .from('notification_rules')
        .select('id, event_type, role, project_id, is_active')
        .order('event_type', { ascending: true })
        .limit(500),
      service.from('projects').select('id, name').eq('is_active', true).order('name'),
    ])

    return NextResponse.json({
      rules: rules ?? [],
      projects: projects ?? [],
      roles: NOTIFICATION_ROLES,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'load failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const body = (await request.json().catch(() => ({}))) as {
      id?: string
      event_type?: string
      role?: string
      project_id?: string | null
      is_active?: boolean
    }

    const service = createServiceClient()

    if (body.id) {
      const patch: Record<string, unknown> = {}
      if (typeof body.is_active === 'boolean') patch.is_active = body.is_active
      if (typeof body.role === 'string') patch.role = body.role
      if (typeof body.event_type === 'string') patch.event_type = body.event_type
      if (body.project_id !== undefined) patch.project_id = body.project_id || null
      const { error } = await service.from('notification_rules').update(patch).eq('id', body.id)
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ ok: true })
    }

    if (!body.event_type || !body.role) {
      return NextResponse.json({ error: 'event_type و role لازم است' }, { status: 400 })
    }

    const { error } = await service.from('notification_rules').insert({
      event_type: body.event_type,
      role: body.role,
      project_id: body.project_id || null,
      is_active: body.is_active ?? true,
    })
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return NextResponse.json({ error: 'این قانون قبلاً ثبت شده است.' }, { status: 409 })
      }
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'save failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = createClient()
    const admin = await getAdminUser(supabase)
    if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

    const id = request.nextUrl.searchParams.get('id') ?? ''
    if (!id) return NextResponse.json({ error: 'id لازم است' }, { status: 400 })

    const service = createServiceClient()
    const { error } = await service.from('notification_rules').delete().eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'delete failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
