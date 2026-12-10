/**
 * @file features/admin/components/admin-members-page.tsx
 * @purpose کامپوننت UI — کنترل سنتر و مدیریت اعضا/پروژه (admin-members-page)
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و مدیریت اعضا/پروژه
 * @depends-on shared/hooks/use-supabase, features/admin/services/admin, features/admin/components/shared, shared/components/ui/card, shared/components/ui/button, shared/components/ui/badge, shared/components/ui/select, features/admin/components/control-center-details-context, features/admin/lib/resolve-admin-project, shared/lib/project/project-cookie
 */


'use client'
import { ADMIN_MEMBERS_PAGE_COPY } from '@/features/admin/config'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSupabase } from '@/shared/hooks/use-supabase'
import { fetchAdminProjects, fetchAllMembers } from '@/features/admin/services/admin'
import { logAudit } from '@/shared/lib/audit'
import { PageHeader, LoadingBlock, ErrorBlock, StatusBadge } from '@/features/admin/components/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import {
Select,
SelectContent,
SelectItem,
SelectTrigger,
SelectValue,
} from '@/shared/components/ui/select'
import { useControlCenterDetailsOptional } from '@/features/admin/components/control-center-details-context'
import { buildAddMemberHref, resolveAdminProjectId } from '@/features/admin/lib/resolve-admin-project'
import { isAllProjectsScope } from '@/shared/lib/project/project-cookie'
import type { AdminProject, ProjectMember } from '@/shared/types/admin'
import { formatLoginDisplay } from '@/shared/lib/auth/login-identifier'
import {
  getAdminMemberMessages,
  translateAuditAction,
  translateAuditEntity,
} from '@/shared/lib/i18n/admin-member'
import { getPositionLabel } from '@/shared/lib/i18n/position-labels'
import { useLocale } from '@/shared/components/i18n/locale-provider'
import { Activity, KeyRound, Pencil, ShieldAlert, UserCheck, Users } from 'lucide-react'

export function AdminMembersPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = useSupabase()
  const adminCtx = useControlCenterDetailsOptional()
  const { locale } = useLocale()
  const t = getAdminMemberMessages(locale)
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [projects, setProjects] = useState<AdminProject[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activityMemberId, setActivityMemberId] = useState<string | null>(null)
  const [authActivity, setAuthActivity] = useState<Record<string, string | null>>({})
  const [uploadingAvatarFor, setUploadingAvatarFor] = useState<string | null>(null)
  const [activityLoading, setActivityLoading] = useState(false)
  const [activityData, setActivityData] = useState<{
    lastSignInAt: string | null
    createdAt: string | null
    entries: Array<{ id: string; action: string; entityType: string | null; entityId: string | null; projectId: string | null; createdAt: string }>
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        setLoading(true)
        const [memberData, projectData] = await Promise.all([
          fetchAllMembers(supabase),
          adminCtx?.projects.length ? Promise.resolve(adminCtx.projects) : fetchAdminProjects(supabase),
        ])
        if (cancelled) return
        setMembers(memberData)
        setProjects(projectData)
        // Load last sign-in timestamps for online status.
        try {
          const res = await fetch('/api/admin/auth-activity')
          if (res.ok) {
            const json = await res.json()
            const map: Record<string, string | null> = {}
            for (const u of json?.users ?? []) map[u.id] = u.lastSignInAt ?? null
            if (!cancelled) setAuthActivity(map)
          }
        } catch {
          /* ignore */
        }

        const resolved = resolveAdminProjectId(projectData, {
          queryProjectId: searchParams.get('projectId'),
          scope: adminCtx?.scope,
        })
        if (resolved) setSelectedProjectId(resolved)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : ADMIN_MEMBERS_PAGE_COPY.loadFailed)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [supabase, adminCtx?.projects, adminCtx?.scope, searchParams])

  useEffect(() => {
    if (!adminCtx?.scope || isAllProjectsScope(adminCtx.scope)) return
    setSelectedProjectId(adminCtx.scope)
  }, [adminCtx?.scope])

  function goToAddMember(roleKey?: string) {
    router.push(buildAddMemberHref(selectedProjectId || undefined, roleKey))
  }

  async function toggleActivity(member: ProjectMember) {
    if (activityMemberId === member.id) {
      setActivityMemberId(null)
      setActivityData(null)
      return
    }
    setActivityMemberId(member.id)
    setActivityLoading(true)
    setActivityData(null)
    try {
      const res = await fetch(`/api/admin/member-activity?userId=${encodeURIComponent(member.user_id)}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'failed')
      setActivityData({
        lastSignInAt: data.lastSignInAt ?? null,
        createdAt: data.createdAt ?? null,
        entries: Array.isArray(data.entries) ? data.entries : [],
      })
    } catch {
      setActivityData({ lastSignInAt: null, createdAt: null, entries: [] })
    } finally {
      setActivityLoading(false)
    }
  }

  async function handleAvatarUpload(member: ProjectMember, file: File) {
    if (!file.type.startsWith('image/')) return
    setUploadingAvatarFor(member.id)
    try {
      // Resize to a small square data URL to keep DB payload small.
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const img = new Image()
          img.onload = () => {
            const size = 96
            const canvas = document.createElement('canvas')
            canvas.width = size
            canvas.height = size
            const ctx = canvas.getContext('2d')
            if (!ctx) { reject(new Error('canvas')); return }
            const scale = Math.max(size / img.width, size / img.height)
            const w = img.width * scale
            const h = img.height * scale
            ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
            resolve(canvas.toDataURL('image/jpeg', 0.82))
          }
          img.onerror = () => reject(new Error('image'))
          img.src = String(reader.result)
        }
        reader.onerror = () => reject(new Error('read'))
        reader.readAsDataURL(file)
      })

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: dataUrl })
        .eq('id', member.user_id)
      if (updateError) throw updateError

      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, avatar_url: dataUrl } : m))
      )

      void logAudit(supabase, {
        action: 'avatar.updated',
        entityType: 'project_member',
        entityId: member.id,
        projectId: member.project_id,
      })
    } catch {
      // ignore
    } finally {
      setUploadingAvatarFor(null)
    }
  }

  function isOnline(userId: string): boolean {
    const last = authActivity[userId]
    if (!last) return false
    const diff = Date.now() - new Date(last).getTime()
    return diff >= 0 && diff < 15 * 60 * 1000
  }

  if (loading) return <LoadingBlock label={t.loadingPositions} />
  if (error) return <ErrorBlock message={error} onRetry={() => window.location.reload()} />

  const projectMembers = selectedProjectId
    ? members.filter((m) => m.project_id === selectedProjectId)
    : members
  const activeCount = projectMembers.filter((m) => m.is_active).length
  const pendingPassword = projectMembers.filter((m) => !m.password_changed_by_member).length
  const hasHseMember = projectMembers.some((m) =>
    (m.positions ?? []).some((p) => p.key === 'hse_officer')
  )

  return (
    <div className="space-y-6 max-w-[1400px]">
      <PageHeader
        title={t.memberManagement}
        description={t.memberManagementDesc}
        actions={
          <Button onClick={() => goToAddMember()} disabled={projects.length === 0}>
            {t.addMember}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="shadow-card">
          <CardContent className="pt-5 flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-bold">{projectMembers.length}</p>
              <p className="text-xs text-muted-foreground">{t.totalMembers}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardContent className="pt-5 flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-bold">{activeCount}</p>
              <p className="text-xs text-muted-foreground">{t.activeMembers}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardContent className="pt-5 flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-bold">{pendingPassword}</p>
              <p className="text-xs text-muted-foreground">{t.passwordPending}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {projects.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{t.project}:</span>
          <Select
            value={selectedProjectId || undefined}
            onValueChange={(id) => {
              setSelectedProjectId(id)
              adminCtx?.setScope(id)
            }}
          >
            <SelectTrigger className="w-[240px]">
              <SelectValue placeholder={t.selectProject} />
            </SelectTrigger>
            <SelectContent position="popper" sideOffset={4}>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <Card className="border-dashed">
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground text-sm">{t.createProjectFirst}</p>
            <Button asChild className="mt-4" size="sm">
              <Link href="/admin/projects">{t.createProject}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {selectedProjectId && !hasHseMember ? (
        <Card className="border-amber-200 bg-amber-50/70 shadow-card">
          <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-amber-950">{ADMIN_MEMBERS_PAGE_COPY.hseMissingTitle}</p>
                <p className="text-xs text-amber-900/80 mt-0.5">
                  {ADMIN_MEMBERS_PAGE_COPY.hseMissingHint}
                </p>
              </div>
            </div>
            <Button
              type="button"
              className="bg-amber-800 hover:bg-amber-900 text-white"
              onClick={() => goToAddMember('hse_officer')}
            >
              {ADMIN_MEMBERS_PAGE_COPY.defineHse}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card className="shadow-card overflow-hidden">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">{t.teamDirectory}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {projectMembers.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">{t.noMembers}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30">
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{t.fullName}</th>
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{t.online}</th>
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{t.siteRole}</th>
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{t.username}</th>
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{t.email}</th>
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{t.initialPassword}</th>
                    <th className="text-left font-medium text-muted-foreground px-4 py-3">{ADMIN_MEMBERS_PAGE_COPY.status}</th>
                    <th className="text-right font-medium text-muted-foreground px-4 py-3">{ADMIN_MEMBERS_PAGE_COPY.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {projectMembers.map((member) => (
                    <tr key={member.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <label className="relative cursor-pointer group" title={t.avatarTitle}>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingAvatarFor === member.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0]
                                if (f) handleAvatarUpload(member, f)
                                e.target.value = ''
                              }}
                            />
                            {member.avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={member.avatar_url}
                                alt={member.full_name}
                                className="h-9 w-9 rounded-full object-cover border"
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center text-xs font-semibold text-muted-foreground border">
                                {member.full_name?.charAt(0) || '?'}
                              </div>
                            )}
                            {uploadingAvatarFor === member.id ? (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full text-[10px] text-white">...</span>
                            ) : null}
                          </label>
                          <p className="font-medium">{member.full_name}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {isOnline(member.user_id) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-xs font-medium">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            {t.online}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-xs font-medium" title={authActivity[member.user_id] ? new Date(authActivity[member.user_id] as string).toLocaleString('fa-IR') : ''}>
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            {t.offline}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {(member.positions ?? []).map((pos) => (
                            <Badge key={pos.id} variant="outline" className="text-xs font-normal">
                              {getPositionLabel(pos, 'fa')}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">{formatLoginDisplay(member.email)}</td>
                      <td className="px-4 py-3.5 text-xs">
                        {member.contact_email ||
                          (!member.email.toLowerCase().endsWith('@site.local') ? member.email : (
                            <span className="text-muted-foreground">—</span>
                          ))}
                      </td>
                      <td className="px-4 py-3.5">
                        <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                          {member.admin_visible_password || '—'}
                        </code>
                        {member.password_changed_by_member ? (
                          <span className="ms-1 text-[10px] text-amber-700">(تغییر کرده)</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge active={member.is_active} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleActivity(member)}
                            title="فعالیت و آخرین ورود"
                          >
                            <Activity className="h-3.5 w-3.5 mr-1" />
                            {t.activity}
                          </Button>
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/admin/projects/${member.project_id}/members/${member.id}`}>
                              <Pencil className="h-3.5 w-3.5 mr-1" />
                              {ADMIN_MEMBERS_PAGE_COPY.edit}
                            </Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      {activityMemberId ? (
        <Card className="shadow-card">
          <CardHeader className="border-b bg-muted/20 pb-4">
            <CardTitle className="text-base font-semibold">{t.activityTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {activityLoading ? (
                                <p className="text-sm text-muted-foreground">{t.loading}</p>
            ) : activityData ? (
              <>
                <div className="flex flex-wrap gap-4 text-sm">
                  <div>
                    <span className="font-medium">{t.lastSignIn}: </span>
                    {activityData.lastSignInAt
                      ? new Date(activityData.lastSignInAt).toLocaleString('fa-IR')
                      : '—'}
                  </div>
                  <div>
                    <span className="font-medium">{t.accountCreated}: </span>
                    {activityData.createdAt
                      ? new Date(activityData.createdAt).toLocaleString('fa-IR')
                      : '—'}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium mb-2">{t.auditLog}:</p>
                  {activityData.entries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t.noActions}</p>
                  ) : (
                    <ul className="space-y-1 max-h-64 overflow-auto text-xs">
                      {activityData.entries.map((e) => (
                        <li key={e.id} className="flex justify-between gap-2 border-b py-1">
                          <span>
                            {translateAuditAction(e.action)}
                            {e.entityType ? ` (${translateAuditEntity(e.entityType)})` : ''}
                          </span>
                          <span className="text-muted-foreground">{new Date(e.createdAt).toLocaleString('fa-IR')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
