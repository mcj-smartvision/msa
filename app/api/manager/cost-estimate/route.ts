/**
 * @file app/api/manager/cost-estimate/route.ts
 * @purpose ماژول — مسیرها و layout (route)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/supabase/service, features/site-ops/lib/auth, features/site-ops/domain/errors, features/admin/lib/access, features/manager/lib/access, features/manager/lib/load-cost-estimate, features/finance/lib/load-live-cost-inputs, features/manager/lib/cost-estimate, features/calc-trace/lib/history
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'
import { createServiceClient } from '@/shared/lib/supabase/service'
import { loadMemberPositionKeys, requireUser } from '@/features/site-ops/lib/auth'
import { SiteOpsError } from '@/features/site-ops/domain/errors'
import { isSystemAdmin } from '@/features/admin/lib/access'
import { assertManagerAccess, todayIsoTehran } from '@/features/manager/lib/access'
import { loadCostEstimateOverview } from '@/features/manager/lib/load-cost-estimate'
import { loadLiveCostInputs } from '@/features/finance/lib/load-live-cost-inputs'
import {
  buildBac,
  bacChangeReasonError,
  bacValueChanged,
  canEditCostEstimate,
  estimateIssues,
  estimateToRow,
  freezeInitialBac,
  validateEstimate,
  wbsDirectCost,
} from '@/features/manager/lib/cost-estimate'
import { attachTraceHistory } from '@/features/calc-trace/lib/history'
import { workshopErrorResponse } from '@/features/workshop/lib/service'
import { normalizeLocale } from '@/features/project-init/lib/i18n/utils'
import { LOCALE_COOKIE } from '@/shared/lib/i18n/locale-cookie'
import { getOverviewReasons } from '@/features/manager/lib/i18n/overview-alerts'
import type { FormLocale } from '@/features/project-init/lib/i18n/types'

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' }

async function permissions(supabase: ReturnType<typeof createClient>, userId: string, projectId: string) {
  const [admin, keys] = await Promise.all([
    isSystemAdmin(supabase, userId),
    loadMemberPositionKeys(supabase, userId, projectId),
  ])
  return { admin, canEdit: canEditCostEstimate({ isSystemAdmin: admin, positionKeys: keys }) }
}

async function respond(
  supabase: ReturnType<typeof createClient>,
  service: ReturnType<typeof createServiceClient>,
  projectId: string,
  today: string,
  canEdit: boolean,
  admin: boolean,
  locale: FormLocale
) {
  const overview = await loadCostEstimateOverview(supabase, service, projectId, today, canEdit, admin, locale)
  if (overview.traces) await attachTraceHistory(service, projectId, overview.traces, today)
  return NextResponse.json(overview, { headers: NO_STORE })
}

/** GET /api/manager/cost-estimate?projectId= — estimate settings, BAC breakdown, EVM and alerts. */
export async function GET(request: NextRequest) {
  try {
    const locale = normalizeLocale(request.cookies.get(LOCALE_COOKIE)?.value)
    const R = getOverviewReasons(locale)
    const projectId = request.nextUrl.searchParams.get('projectId') ?? ''
    if (!projectId) throw new SiteOpsError('VALIDATION', R.projectIdRequired)

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertManagerAccess(supabase, user.id, projectId)
    const { admin, canEdit } = await permissions(supabase, user.id, projectId)
    return await respond(supabase, createServiceClient(), projectId, todayIsoTehran(), canEdit, admin, locale)
  } catch (error) {
    return workshopErrorResponse(error)
  }
}

/**
 * PUT /api/manager/cost-estimate — save the settings. `approve: true` also approves the estimate;
 * when the estimate still has warnings, approval needs `acknowledgeWarnings: true` (409 otherwise).
 * Saving without approving clears an earlier approval, since the approved numbers have changed.
 */
export async function PUT(request: NextRequest) {
  try {
    const locale = normalizeLocale(request.cookies.get(LOCALE_COOKIE)?.value)
    const R = getOverviewReasons(locale)
    const body = (await request.json().catch(() => null)) as {
      projectId?: string
      settings?: Record<string, unknown>
      approve?: boolean
      acknowledgeWarnings?: boolean
      bacChangeReason?: string
      bacSource?: 'manual' | 'calculated'
    } | null
    const projectId = body?.projectId ?? ''
    if (!projectId) throw new SiteOpsError('VALIDATION', R.projectIdRequired)

    const supabase = createClient()
    const user = await requireUser(supabase)
    await assertManagerAccess(supabase, user.id, projectId)
    const { admin, canEdit } = await permissions(supabase, user.id, projectId)
    if (!canEdit) {
      throw new SiteOpsError(
        'FORBIDDEN',
        locale === 'fa' ? 'فقط مدیر پروژه می‌تواند تنظیمات مالی را تغییر دهد' : 'Only the project manager can change financial settings'
      )
    }

    const validation = validateEstimate(body?.settings ?? {})
    if (validation.ok === false) {
      return NextResponse.json({ error: 'مقادیر واردشده معتبر نیست', fieldErrors: validation.errors }, { status: 400 })
    }

    const service = createServiceClient()
    const today = todayIsoTehran()
    const approve = body?.approve === true
    if (approve) {
      const inputs = await loadLiveCostInputs(service, projectId, today)
      const direct = wbsDirectCost(
        inputs.evm.basis,
        inputs.evm.activities.map((a) => ({
          id: a.id,
          kind: a.kind,
          wbs: a.wbs,
          name: a.name,
          quantity: a.quantity,
          unitPrice: a.unitPrice,
          budget: a.budget,
          weight: a.weight,
        }))
      )
      const warnings = estimateIssues(validation.value, direct, buildBac(validation.value, direct)).filter(
        (issue) => issue.level === 'warning'
      )
      if (warnings.length && body?.acknowledgeWarnings !== true) {
        return NextResponse.json(
          { error: 'پیش از تأیید، هشدارهای برآورد را بررسی کنید', issues: warnings },
          { status: 409 }
        )
      }
    }

    const now = new Date().toISOString()

    // BAC change control: detect a change in the manual BAC and require a reason.
    const newBac = validation.value.bacValue
    let oldBac: number | null = null
    let initialBac: number | null = null
    let bacColumnsPresent = true
    try {
      const { data: existing, error: exErr } = await service
        .from('project_cost_estimates')
        .select('bac_value, bac_initial_value')
        .eq('project_id', projectId)
        .maybeSingle()
      if (exErr && /column .* does not exist|does not exist/i.test(exErr.message ?? '')) {
        bacColumnsPresent = false
      } else if (!exErr) {
        oldBac = (existing as { bac_value?: number | null } | null)?.bac_value ?? null
        initialBac = (existing as { bac_initial_value?: number | null } | null)?.bac_initial_value ?? null
      }
    } catch {
      bacColumnsPresent = false
    }

    const bacChanged = bacValueChanged(oldBac, newBac, bacColumnsPresent)
    const reasonError = bacChangeReasonError(bacChanged, body?.bacChangeReason)
    if (reasonError) {
      return NextResponse.json({ error: reasonError }, { status: 400 })
    }
    if (bacChanged && bacColumnsPresent) {
      const reason = (body?.bacChangeReason ?? '').trim()
      await service.from('project_bac_history').insert({
        project_id: projectId,
        old_value: oldBac,
        new_value: newBac as number,
        reason,
        changed_by: user.id,
        changed_at: now,
      })
    }

    const upsertRow: Record<string, unknown> = {
      project_id: projectId,
      ...estimateToRow(validation.value),
      approved_at: approve ? now : null,
      approved_by: approve ? user.id : null,
      updated_by: user.id,
      updated_at: now,
    }
    if (bacColumnsPresent) {
      // BAC is always the manual value; there is no calculated fallback.
      upsertRow.bac_source = 'manual'
      upsertRow.bac_changed_by = user.id
      upsertRow.bac_changed_at = now
      // Freeze initial BAC on first registration.
      upsertRow.bac_initial_value = freezeInitialBac(initialBac, newBac)
    }

    const { error } = await service.from('project_cost_estimates').upsert(
      upsertRow,
      { onConflict: 'project_id' }
    )
    if (error) {
      if (/does not exist|schema cache|Could not find/i.test(error.message)) {
        throw new SiteOpsError('VALIDATION', 'جدول برآورد هنوز ساخته نشده است (database/106-project-cost-estimates.sql را اجرا کنید)')
      }
      throw new SiteOpsError('VALIDATION', error.message)
    }

    return await respond(supabase, service, projectId, today, true, admin, locale)
  } catch (error) {
    return workshopErrorResponse(error)
  }
}
