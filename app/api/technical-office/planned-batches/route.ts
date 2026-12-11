import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { assertProjectAccess, requireUser } from '@/features/site-ops/lib/auth'
import {
  listBatches,
  rollbackBatch,
} from '@/features/technical-office/lib/planned-progress-batch'

export async function GET(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) return NextResponse.json({ error: 'projectId لازم است' }, { status: 400 })
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const batches = await listBatches(supabase, projectId)
    return NextResponse.json({ batches })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'بارگذاری batchها ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    const batchId = request.nextUrl.searchParams.get('batchId') ?? ''
    if (!projectId || !batchId) {
      return NextResponse.json({ error: 'projectId و batchId لازم است' }, { status: 400 })
    }
    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertProjectAccess(supabase, user.id, projectId)
    const result = await rollbackBatch(supabase, { projectId, batchId, userId: user.id })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'برگشت batch ناموفق بود'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
