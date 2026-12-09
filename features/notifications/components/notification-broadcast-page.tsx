/**
 * @file features/notifications/components/notification-broadcast-page.tsx
 * @purpose صفحهٔ پیام همگانی ادمین
 * @safe-to-edit CAREFUL
 * @affects پیام همگانی
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Megaphone } from 'lucide-react'
import { PageHeader } from '@/features/admin/components/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Button } from '@/shared/components/ui/button'

interface Project {
  id: string
  name: string
}

interface Role {
  key: string
  label: string
}

type Result = {
  sent: number
  notConnected: number
  failed: number
  queued: number
  total: number
} | null

export function NotificationBroadcastPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [text, setText] = useState('')
  const [audience, setAudience] = useState<'all' | 'role' | 'project'>('all')
  const [role, setRole] = useState('project_manager')
  const [projectId, setProjectId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/notification-rules', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) return
      setProjects(json.projects ?? [])
      setRoles(json.roles ?? [])
      if (!projectId && json.projects?.[0]?.id) setProjectId(json.projects[0].id)
    } catch {
      /* ignore */
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  async function send() {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const res = await fetch('/api/admin/notifications/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, audience, role, projectId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'ارسال ناموفق بود')
      setResult(json as Result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال ناموفق بود')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-[900px] space-y-6">
      <PageHeader
        title="پیام همگانی"
        description="متن کوتاه بفرستید. فقط اعضای متصل به تلگرام پیام را دریافت می‌کنند."
      />

      <Card className="shadow-card">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">مخاطب و متن</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="audience"
                checked={audience === 'all'}
                onChange={() => setAudience('all')}
              />
              همهٔ کاربران
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="audience"
                checked={audience === 'role'}
                onChange={() => setAudience('role')}
              />
              یک سمت در یک پروژه
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="audience"
                checked={audience === 'project'}
                onChange={() => setAudience('project')}
              />
              همهٔ اعضای یک پروژه
            </label>
          </div>

          {audience !== 'all' ? (
            <div className="flex flex-wrap gap-3">
              {audience === 'role' ? (
                <label className="space-y-1 text-xs text-slate-600">
                  <span className="block">سمت</span>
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
              ) : null}
              <label className="space-y-1 text-xs text-slate-600">
                <span className="block">پروژه</span>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="h-9 rounded-[8px] border border-slate-300 bg-white px-2 text-sm"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          <label className="block space-y-1 text-xs text-slate-600">
            <span className="block">متن پیام</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              maxLength={3500}
              className="w-full rounded-[10px] border border-slate-300 p-3 text-sm"
              placeholder="متن کوتاه فارسی…"
            />
          </label>

          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          {result ? (
            <div className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              ارسال‌شده: {result.sent} · در صف: {result.queued} · متصل نیست: {result.notConnected} · ناموفق: {result.failed} · کل: {result.total}
            </div>
          ) : null}

          <Button type="button" onClick={send} disabled={busy || !text.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
            ارسال پیام
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
