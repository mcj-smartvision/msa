/**
 * @file features/admin/components/member-dashboard-switcher.tsx
 * @purpose کامپوننت UI — کشوی داشبورد پرسنل برای ادمین
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و پیش‌نمایش داشبورد اعضا
 * @depends-on shared/types/dashboard, features/admin/lib/view-as-copy, shared/lib/utils
 */

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Loader2, LogOut, Search, Users } from 'lucide-react'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'
import { VIEW_AS_ACCOUNT_COPY as copy } from '@/features/admin/lib/view-as-copy'
import { cn } from '@/shared/lib/utils'

interface MemberOption {
  id: string
  name: string
  email: string
  roleTitle: string
  projectId: string
  projectName: string
  href: string
  hasDashboard: boolean
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  )
}

/** Header dropdown: open any member's dashboard exactly as that member sees it. */
export function MemberDashboardSwitcher({ active = null }: { active?: ViewAsHeaderInfo | null }) {
  const [open, setOpen] = useState(false)
  const [members, setMembers] = useState<MemberOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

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
    if (!open || members) return
    let cancelled = false
    void fetch('/api/admin/member-dashboards')
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as {
          members?: MemberOption[]
          error?: string
        }
        if (!response.ok) throw new Error(data.error ?? copy.failed)
        return data.members ?? []
      })
      .then((list) => {
        if (cancelled) return
        setMembers(list)
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : copy.failed)
      })
    return () => {
      cancelled = true
    }
  }, [open, members])

  const grouped = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = (members ?? []).filter((member) => {
      if (!needle) return true
      return [member.name, member.email, member.roleTitle, member.projectName].some((value) =>
        value.toLowerCase().includes(needle)
      )
    })
    const groups = new Map<string, MemberOption[]>()
    for (const member of list) {
      const key = member.projectName || '—'
      const bucket = groups.get(key)
      if (bucket) bucket.push(member)
      else groups.set(key, [member])
    }
    return Array.from(groups.entries())
  }, [members, query])

  async function openMember(member: MemberOption) {
    if (!member.hasDashboard) {
      setOpen(false)
      window.location.assign(member.href)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/view-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: member.id }),
      })
      if (!response.ok) throw new Error(copy.failed)
      setOpen(false)
      window.location.assign(member.href)
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : copy.failed)
    }
  }

  async function exitPreview() {
    setBusy(true)
    try {
      await fetch('/api/admin/view-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: null }),
      })
    } finally {
      window.location.assign('/admin')
    }
  }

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
            'max-w-[110px] truncate text-xs font-medium',
            active ? 'text-emerald-700' : 'text-slate-800'
          )}
          title={active ? active.name : copy.menuLabel}
        >
          {active ? active.name : copy.menuLabel}
        </span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full z-50 mt-1 w-[330px] overflow-hidden rounded-[12px] border border-slate-200 bg-white shadow-lg end-0"
        >
          <div className="border-b border-slate-100 px-3 py-2.5">
            <p className="text-[13px] font-semibold text-slate-900">{copy.menuLabel}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{copy.hint}</p>
            <label className="mt-2 flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2 focus-within:border-slate-400">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copy.search}
                className="h-full w-full border-0 bg-transparent p-0 text-xs text-slate-800 outline-none placeholder:text-slate-400"
                aria-label={copy.search}
              />
            </label>
          </div>

          <div className="max-h-[min(58vh,400px)] overflow-y-auto py-1">
            {error ? (
              <p className="px-3 py-2 text-[11px] text-red-600">{error}</p>
            ) : members === null ? (
              <div className="flex items-center justify-center gap-2 px-3 py-6 text-[12px] text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {copy.loading}
              </div>
            ) : grouped.length === 0 ? (
              <p className="px-3 py-6 text-center text-[12px] text-slate-500">{copy.empty}</p>
            ) : (
              grouped.map(([projectName, list]) => (
                <div key={projectName}>
                  <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {projectName}
                  </p>
                  {list.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      role="menuitem"
                      disabled={busy}
                      onClick={() => openMember(member)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-slate-50 disabled:opacity-60"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                        {initials(member.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-slate-800">
                          {member.name}
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {member.roleTitle || copy.noRole}
                          {member.hasDashboard ? '' : ` · ${copy.noRoleDashboard}`}
                        </span>
                      </span>
                      {active?.memberId === member.id ? (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          {copy.activeNow}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>

          {active ? (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={exitPreview}
              className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-[12px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              {copy.exit}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
