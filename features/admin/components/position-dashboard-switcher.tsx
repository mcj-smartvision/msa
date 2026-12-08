/**
 * @file features/admin/components/position-dashboard-switcher.tsx
 * @purpose کامپوننت UI — کشوی داشبورد سمت‌ها برای ادمین
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و پیش‌نمایش داشبورد سمت‌ها
 * @depends-on shared/types/dashboard, features/admin/lib/view-as-copy, features/admin/components/control-center-details-context, shared/lib/project/project-cookie, shared/lib/utils
 */

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, LayoutDashboard, Loader2, ShieldCheck, Users } from 'lucide-react'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'
import { VIEW_AS_ACCOUNT_COPY as copy } from '@/features/admin/lib/view-as-copy'
import { useControlCenterDetailsOptional } from '@/features/admin/components/control-center-details-context'
import {
  ALL_PROJECTS_SCOPE,
  PROJECT_CHANGE_EVENT,
  readProjectCookie,
} from '@/shared/lib/project/project-cookie'
import { cn } from '@/shared/lib/utils'

interface PositionOption {
  roleKey: string
  title: string
  projectId: string
  projectName: string
  memberCount: number
  hasMember: boolean
}

interface Payload {
  admin?: { name?: string; email?: string }
  positions?: PositionOption[]
  error?: string
}

/**
 * Header dropdown: open the admin dashboard, the manager dashboard, or any
 * position's dashboard scoped to the project picked in the project switcher.
 * The admin stays signed in as themselves.
 */
export function PositionDashboardSwitcher({
  active = null,
  projectId = null,
  label: labelOverride,
}: {
  active?: ViewAsHeaderInfo | null
  /** Active project resolved on the server (role pages). */
  projectId?: string | null
  /** Trigger text when no position is previewed (e.g. "بازگشت به ادمین" on the manager dashboard). */
  label?: string
}) {
  const adminCtx = useControlCenterDetailsOptional()
  const [open, setOpen] = useState(false)
  const [positions, setPositions] = useState<PositionOption[] | null>(null)
  const [admin, setAdmin] = useState<{ name: string; email: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cookieProject, setCookieProject] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setCookieProject(readProjectCookie())
    function onProjectChange(event: Event) {
      const id = (event as CustomEvent<string>).detail
      setCookieProject(id && id !== ALL_PROJECTS_SCOPE ? id : null)
    }
    window.addEventListener(PROJECT_CHANGE_EVENT, onProjectChange)
    return () => window.removeEventListener(PROJECT_CHANGE_EVENT, onProjectChange)
  }, [])

  useEffect(() => {
    if (!open) return
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!open || positions) return
    let cancelled = false
    void fetch('/api/admin/position-dashboards')
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as Payload
        if (!response.ok) throw new Error(data.error ?? copy.failed)
        return data
      })
      .then((data) => {
        if (cancelled) return
        setPositions(data.positions ?? [])
        setAdmin({ name: data.admin?.name ?? '', email: data.admin?.email ?? '' })
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : copy.failed)
      })
    return () => {
      cancelled = true
    }
  }, [open, positions])

  // Control center: follow the project chip there. Role pages: follow the server project.
  const adminScope = adminCtx?.scope
  const scopeProjectId =
    adminScope !== undefined
      ? adminScope !== ALL_PROJECTS_SCOPE
        ? adminScope
        : null
      : projectId ?? cookieProject

  const { list, groups, scopeProjectName } = useMemo(() => {
    const filtered = (positions ?? []).filter(
      (position) => !scopeProjectId || position.projectId === scopeProjectId
    )
    const buckets = new Map<string, PositionOption[]>()
    for (const position of filtered) {
      const bucket = buckets.get(position.projectName)
      if (bucket) bucket.push(position)
      else buckets.set(position.projectName, [position])
    }
    return {
      list: filtered,
      groups: Array.from(buckets.entries()),
      scopeProjectName: filtered[0]?.projectName ?? null,
    }
  }, [positions, scopeProjectId])

  async function choose(position: PositionOption) {
    if (!position.hasMember || busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/view-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleKey: position.roleKey, projectId: position.projectId }),
      })
      const data = (await response.json().catch(() => ({}))) as { href?: string; error?: string }
      if (!response.ok) throw new Error(data.error ?? copy.failed)
      setOpen(false)
      window.location.assign(data.href ?? '/admin')
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : copy.failed)
    }
  }

  async function go(path: string) {
    if (busy) return
    setBusy(true)
    try {
      await fetch('/api/admin/view-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleKey: null }),
      })
    } finally {
      window.location.assign(path)
    }
  }

  const label = active ? active.roleLabel : labelOverride ?? copy.menuLabel
  const scopedOnly = Boolean(scopeProjectId)

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex h-8 items-center gap-1.5 rounded-[10px] border border-[#5a7088] bg-white py-0 ps-2 pe-1.5 text-start hover:bg-slate-50"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={copy.menuAria}
      >
        <Users className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
        <span
          className={cn(
            'max-w-[120px] truncate text-xs font-medium',
            active ? 'text-emerald-700' : 'text-slate-800'
          )}
          title={active ? `${active.roleLabel} · ${active.projectName}` : labelOverride ?? copy.menuLabel}
        >
          {label}
        </span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full end-0 z-50 mt-1 w-[300px] overflow-hidden rounded-[12px] border border-slate-200 bg-white shadow-lg"
        >
          <div className="border-b border-slate-100 py-1">
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => go('/admin')}
              className={cn(
                'flex w-full items-center gap-2 px-2.5 py-2 text-start hover:bg-slate-50 disabled:opacity-60',
                !active && 'bg-slate-50/70'
              )}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-slate-800">
                  {copy.adminRow}
                  {admin?.name ? ` — ${admin.name}` : ''}
                </span>
                <span className="block truncate text-[11px] text-slate-500">{copy.adminHint}</span>
              </span>
              {!active ? <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : null}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => go('/dashboard/manager')}
              className="flex w-full items-center gap-2 px-2.5 py-2 text-start hover:bg-slate-50 disabled:opacity-60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-slate-800">
                  {copy.managerRow}
                </span>
                <span className="block truncate text-[11px] text-slate-500">{copy.managerHint}</span>
              </span>
            </button>
          </div>

          <div className="max-h-[min(54vh,380px)] overflow-y-auto py-1">
            <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              {copy.positionsSection}
              {scopedOnly && scopeProjectName ? ` · ${scopeProjectName}` : ''}
            </p>
            {error ? (
              <p className="px-2.5 py-2 text-[11px] text-red-600">{error}</p>
            ) : positions === null ? (
              <div className="flex items-center justify-center gap-2 px-2.5 py-6 text-[12px] text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {copy.loading}
              </div>
            ) : list.length === 0 ? (
              <p className="px-2.5 py-6 text-center text-[12px] text-slate-500">{copy.empty}</p>
            ) : scopedOnly ? (
              list.map((position) => (
                <PositionRow
                  key={`${position.projectId}|${position.roleKey}`}
                  position={position}
                  active={active}
                  busy={busy}
                  onSelect={choose}
                />
              ))
            ) : (
              groups.map(([projectName, group]) => (
                <div key={projectName}>
                  <p className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-medium text-slate-500">
                    {projectName}
                  </p>
                  {group.map((position) => (
                    <PositionRow
                      key={`${position.projectId}|${position.roleKey}`}
                      position={position}
                      active={active}
                      busy={busy}
                      onSelect={choose}
                    />
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function PositionRow({
  position,
  active,
  busy,
  onSelect,
}: {
  position: PositionOption
  active: ViewAsHeaderInfo | null
  busy: boolean
  onSelect: (position: PositionOption) => void
}) {
  const isActive = active?.roleKey === position.roleKey && active?.projectId === position.projectId
  return (
    <button
      type="button"
      role="menuitem"
      disabled={busy || !position.hasMember}
      onClick={() => onSelect(position)}
      className="flex w-full items-center gap-2 px-2.5 py-2 text-start hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
        {position.title.slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-slate-800">{position.title}</span>
        <span className="block truncate text-[11px] text-slate-500">
          {position.hasMember ? copy.peopleCount(position.memberCount) : copy.noMember}
        </span>
      </span>
      {isActive ? (
        <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
          {copy.activeNow}
        </span>
      ) : null}
    </button>
  )
}
