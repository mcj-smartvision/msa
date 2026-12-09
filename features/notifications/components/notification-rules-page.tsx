/**
 * @file features/notifications/components/notification-rules-page.tsx
 * @purpose صفحهٔ ادمین برای مدیریت قوانین اعلان
 * @safe-to-edit CAREFUL
 * @affects قوانین اعلان
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { PageHeader, LoadingBlock, ErrorBlock } from '@/features/admin/components/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import {
  NOTIFICATION_EVENT_KEYS,
  eventLabel,
  roleLabel,
} from '@/features/notifications/lib/config'

interface Rule {
  id: string
  event_type: string
  role: string
  project_id: string | null
  is_active: boolean
}

interface Project {
  id: string
  name: string
}

interface Role {
  key: string
  label: string
}

export function NotificationRulesPage() {
  const [rules, setRules] = useState<Rule[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [eventType, setEventType] = useState<string>(NOTIFICATION_EVENT_KEYS[0])
  const [role, setRole] = useState('project_manager')
  const [projectId, setProjectId] = useState('')

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/admin/notification-rules', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'بارگذاری ناموفق بود')
      setRules(json.rules ?? [])
      setProjects(json.projects ?? [])
      setRoles(json.roles ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری ناموفق بود')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function addRule() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/notification-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: eventType, role, project_id: projectId || null }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'ثبت قانون ناموفق بود')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت قانون ناموفق بود')
    } finally {
      setBusy(false)
    }
  }

  async function toggleRule(rule: Rule) {
    setBusy(true)
    try {
      const res = await fetch('/api/admin/notification-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rule.id, is_active: !rule.is_active }),
      })
      if (!res.ok) throw new Error('تغییر وضعیت ناموفق بود')
      setRules((current) =>
        current.map((r) => (r.id === rule.id ? { ...r, is_active: !r.is_active } : r))
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود')
    } finally {
      setBusy(false)
    }
  }

  async function removeRule(rule: Rule) {
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/notification-rules?id=${encodeURIComponent(rule.id)}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('حذف ناموفق بود')
      setRules((current) => current.filter((r) => r.id !== rule.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف ناموفق بود')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingBlock label="در حال بارگذاری قوانین…" />
  if (error && rules.length === 0) return <ErrorBlock message={error} onRetry={() => window.location.reload()} />

  return (
    <div className="max-w-[1200px] space-y-6">
      <PageHeader
        title="قوانین اعلان"
        description="هر رویداد به کدام سمت‌ها برود. گیرنده فقط از اعضای همان پروژه است و بدون دسترسی به پروژه، اعلان نمی‌گیرد."
      />

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <Card className="shadow-card">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">افزودن قانون</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <label className="space-y-1 text-xs text-slate-600">
            <span className="block">رویداد</span>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="h-9 rounded-[8px] border border-slate-300 bg-white px-2 text-sm"
            >
              {NOTIFICATION_EVENT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {eventLabel(key)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-600">
            <span className="block">سمت گیرنده</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-9 rounded-[8px] border border-slate-300 bg-white px-2 text-sm"
            >
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-600">
            <span className="block">پروژه (اختیاری)</span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="h-9 rounded-[8px] border border-slate-300 bg-white px-2 text-sm"
            >
              <option value="">همهٔ پروژه‌ها</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="button" onClick={addRule} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            افزودن
          </Button>
        </CardContent>
      </Card>

      <Card className="shadow-card overflow-hidden">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">قوانین فعال</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">رویداد</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">سمت</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">پروژه</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">وضعیت</th>
                  <th className="px-4 py-3 text-end font-medium text-muted-foreground">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {rules.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      قانونی ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  rules.map((rule) => (
                    <tr key={rule.id} className="border-b last:border-0 hover:bg-muted/20">
                      <td className="px-4 py-3">{eventLabel(rule.event_type)}</td>
                      <td className="px-4 py-3">{roleLabel(rule.role)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {rule.project_id
                          ? projects.find((p) => p.id === rule.project_id)?.name ?? rule.project_id
                          : 'همهٔ پروژه‌ها'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={rule.is_active ? 'default' : 'outline'}>
                          {rule.is_active ? 'فعال' : 'خاموش'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleRule(rule)}
                            disabled={busy}
                          >
                            {rule.is_active ? 'خاموش کردن' : 'فعال کردن'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeRule(rule)}
                            disabled={busy}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            حذف
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
