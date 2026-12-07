/**
 * @file features/admin/components/role-dashboard-grid.tsx
 * @purpose کامپوننت UI — داشبورد اعضا بر اساس سمت با تخصیص نام/ایمیل/شماره تماس
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و مدیریت اعضا/پروژه
 * @depends-on features/admin/lib/role-dashboard-routes, features/admin/lib/resolve-admin-project, features/admin/services/admin, shared/hooks/use-supabase, shared/lib/i18n/position-labels, shared/lib/project/project-cookie, shared/types/admin, shared/lib/utils
 */

'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
  getRoleDashboardRoute,
  ROLE_DASHBOARD_ORDER,
  ROLE_DASHBOARD_ROUTES,
} from '@/features/admin/lib/role-dashboard-routes'
import { buildAddMemberHref } from '@/features/admin/lib/resolve-admin-project'
import { deleteProjectMember, updateProjectMember } from '@/features/admin/services/admin'
import { useSupabase } from '@/shared/hooks/use-supabase'
import { writeProjectCookie } from '@/shared/lib/project/project-cookie'
import { getPositionLabel } from '@/shared/lib/i18n/position-labels'
import type { ProjectMember } from '@/shared/types/admin'
import { cn } from '@/shared/lib/utils'
import { ADMIN_ROLE_GRID_COPY as copy } from '@/features/admin/config'
import { Input } from '@/shared/components/ui/input'
import { Button } from '@/shared/components/ui/button'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function contactEmailOf(member: ProjectMember): string | null {
  if (member.contact_email) return member.contact_email
  const login = member.email ?? ''
  return login && !login.toLowerCase().endsWith('@site.local') ? login : null
}

type PositionRow = {
  key: string
  title: string
  href: string
  holders: ProjectMember[]
}

/** Member dashboards, listed by position. Each position exposes its people with editable contacts. */
export function RoleDashboardGrid({
  members,
  projectNames,
  projectId = null,
  onMembersChanged,
}: {
  members: ProjectMember[]
  projectNames?: Map<string, string>
  /** Selected project, or null when viewing all projects. */
  projectId?: string | null
  /** Reloads members after an edit or removal. */
  onMembersChanged?: () => Promise<void> | void
}) {
  const supabase = useSupabase()
  const [expanded, setExpanded] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', email: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const rows = useMemo<PositionRow[]>(() => {
    const keys = Object.keys(ROLE_DASHBOARD_ROUTES).sort((a, b) => {
      const ia = ROLE_DASHBOARD_ORDER.indexOf(a as (typeof ROLE_DASHBOARD_ORDER)[number])
      const ib = ROLE_DASHBOARD_ORDER.indexOf(b as (typeof ROLE_DASHBOARD_ORDER)[number])
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
    })

    return keys.map((key) => {
      const href = ROLE_DASHBOARD_ROUTES[key]!
      const holders: ProjectMember[] = []
      const seen = new Set<string>()
      for (const member of members) {
        for (const position of member.positions ?? []) {
          if (getRoleDashboardRoute(position.key) !== href) continue
          if (seen.has(member.id)) continue
          seen.add(member.id)
          holders.push(member)
        }
      }
      return {
        key,
        title: getPositionLabel({ key, title: key }, 'fa'),
        href,
        holders,
      }
    })
  }, [members])

  const multiProject = useMemo(() => new Set(members.map((m) => m.project_id)).size > 1, [members])

  function startEdit(member: ProjectMember) {
    setError(null)
    setEditingId(member.id)
    setForm({
      name: member.full_name ?? '',
      email: contactEmailOf(member) ?? '',
      phone: member.phone ?? '',
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setError(null)
  }

  async function saveEdit(member: ProjectMember) {
    setSaving(true)
    setError(null)
    try {
      await updateProjectMember(supabase, member.id, {
        full_name: form.name.trim(),
        contact_email: form.email.trim(),
        phone: form.phone.trim(),
      })
      await onMembersChanged?.()
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.contactSaveFailed)
    } finally {
      setSaving(false)
    }
  }

  async function removeMember(member: ProjectMember) {
    const label = member.full_name || contactEmailOf(member) || member.email
    if (!window.confirm(copy.deleteConfirm(label))) return
    setBusyId(member.id)
    setError(null)
    try {
      await deleteProjectMember(supabase, member.id)
      await onMembersChanged?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.deleteFailed)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-2">
      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
      ) : null}
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
        {rows.map((row) => {
          const open = expanded === row.key
          return (
            <li key={row.key}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                  setExpanded(open ? null : row.key)
                  setEditingId(null)
                  setError(null)
                }}
                className="flex w-full items-center gap-3 bg-white px-4 py-3 text-start transition-colors hover:bg-slate-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                  {row.title.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{row.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {row.holders.length > 0
                      ? row.holders.map((m) => m.full_name || m.email).join(copy.nameListJoin)
                      : copy.noOneForRole}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
                    row.holders.length > 0 ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-700'
                  )}
                >
                  {row.holders.length > 0 ? copy.peopleCount(row.holders.length) : copy.noMember}
                </span>
                <ChevronDown
                  className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')}
                  aria-hidden
                />
              </button>

              {open ? (
                <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {copy.positionMembers}
                    </p>
                    <Link
                      href={buildAddMemberHref(projectId ?? undefined, row.key)}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      <Plus className="h-3 w-3" aria-hidden />
                      {copy.addToPosition}
                    </Link>
                  </div>

                  {row.holders.length === 0 ? (
                    <p className="text-xs text-slate-500">{copy.noOneForRole}</p>
                  ) : (
                    <ul className="space-y-2">
                      {row.holders.map((member) => {
                        const editing = editingId === member.id
                        const email = contactEmailOf(member)
                        const projectName = multiProject ? projectNames?.get(member.project_id) : undefined
                        return (
                          <li
                            key={member.id}
                            className={cn(
                              'rounded-lg border border-slate-200 bg-white px-3 py-2.5',
                              !member.is_active && 'opacity-60'
                            )}
                          >
                            {editing ? (
                              <div className="space-y-2">
                                <div className="grid gap-2 sm:grid-cols-3">
                                  <label className="space-y-1">
                                    <span className="text-[11px] text-slate-500">{copy.contactName}</span>
                                    <Input
                                      value={form.name}
                                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                                      className="h-8 text-xs"
                                    />
                                  </label>
                                  <label className="space-y-1">
                                    <span className="text-[11px] text-slate-500">{copy.contactEmail}</span>
                                    <Input
                                      type="email"
                                      value={form.email}
                                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                                      className="h-8 text-xs"
                                      placeholder="name@gmail.com"
                                    />
                                  </label>
                                  <label className="space-y-1">
                                    <span className="text-[11px] text-slate-500">{copy.contactPhone}</span>
                                    <Input
                                      value={form.phone}
                                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                                      className="h-8 text-xs"
                                      placeholder="0912..."
                                    />
                                  </label>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 px-2 text-[11px]"
                                    disabled={saving}
                                    onClick={() => saveEdit(member)}
                                  >
                                    {saving ? copy.savingContact : copy.saveContact}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-[11px]"
                                    onClick={cancelEdit}
                                  >
                                    <X className="h-3 w-3" aria-hidden />
                                    {copy.cancelEdit}
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                                  {initials(member.full_name || member.email || '?')}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-slate-900">
                                    {member.full_name || member.email}
                                    {!member.is_active ? (
                                      <span className="ms-1 text-[10px] font-normal text-slate-400">
                                        ({copy.inactive})
                                      </span>
                                    ) : null}
                                  </p>
                                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                    <span className="font-mono">{email ?? copy.noContactEmail}</span>
                                    {' · '}
                                    <span dir="ltr">{member.phone || copy.noContactPhone}</span>
                                    {projectName ? ` · ${projectName}` : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(member)}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                                  >
                                    <Pencil className="h-3 w-3" aria-hidden />
                                    {copy.editContact}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === member.id}
                                    onClick={() => removeMember(member)}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" aria-hidden />
                                    {copy.deleteMember}
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}

                  <Link
                    href={`${row.href}?projectId=${encodeURIComponent(
                      projectId ?? row.holders[0]?.project_id ?? ''
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      const target = projectId ?? row.holders[0]?.project_id
                      if (target) writeProjectCookie(target)
                    }}
                    className="group inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    {copy.openDashboard}
                    <ChevronLeft
                      className="h-3 w-3 text-slate-300 transition-colors group-hover:text-slate-600"
                      aria-hidden
                    />
                  </Link>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
