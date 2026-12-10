/**
 * @file features/notifications/components/admin-telegram-page.tsx
 * @purpose پنل ادمین: وضعیت اتصال تلگرام اعضا، دعوت، یادآوری و QR
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 * @depends-on features/admin/components/shared, shared/components/ui/*
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Unplug,
  Users,
  X,
} from 'lucide-react'
import { PageHeader, LoadingBlock, ErrorBlock } from '@/features/admin/components/shared'
import { useControlCenterDetailsOptional } from '@/features/admin/components/control-center-details-context'
import { ALL_PROJECTS_SCOPE } from '@/shared/lib/project/project-cookie'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'

interface MemberRow {
  id: string
  name: string
  email: string | null
  contactEmail: string | null
  connected: boolean
  enabled: boolean
  connectedAt: string | null
  roles: string[]
  projects: string[]
}

interface Health {
  env: {
    telegramBotToken: boolean
    telegramBotUsername: boolean
    telegramWebhookSecret: boolean
    appUrl: boolean
    cronSecret: boolean
  }
  expectedWebhookUrl: string
  tables: Array<{ name: string; exists: boolean }>
  tableCheckError: string | null
  webhook: {
    url: string
    matchesExpected: boolean
    pendingUpdateCount: number
    lastErrorMessage: string | null
    lastErrorDate: number | null
    error: string | null
  }
}

interface StatusResponse {
  members: MemberRow[]
  warnings?: string[]
  health?: Health
  summary: { total: number; connected: number; disconnected: number }
  telegram: { configured: boolean; botUsername: string; webhookSecretSet: boolean }
}

type InviteCounts = {
  sent: number
  noEmail: number
  failed: number
  alreadyConnected: number
}

export function AdminTelegramPage() {
  const adminCtx = useControlCenterDetailsOptional()
  const scopeProjectId = adminCtx?.scope && adminCtx.scope !== ALL_PROJECTS_SCOPE ? adminCtx.scope : null
  const [data, setData] = useState<StatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [counts, setCounts] = useState<InviteCounts | null>(null)
  const [qrLink, setQrLink] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [adminAlerts, setAdminAlerts] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const statusUrl = scopeProjectId
        ? `/api/admin/telegram/status?projectId=${encodeURIComponent(scopeProjectId)}`
        : '/api/admin/telegram/status'
      const [statusRes, settingsRes] = await Promise.all([
        fetch(statusUrl, { cache: 'no-store' }),
        fetch('/api/admin/notification-settings', { cache: 'no-store' }),
      ])
      const statusJson = await statusRes.json()
      if (!statusRes.ok) throw new Error(statusJson?.error || 'بارگذاری ناموفق بود')
      setData(statusJson as StatusResponse)
      if (settingsRes.ok) {
        const settingsJson = await settingsRes.json()
        setAdminAlerts(Boolean(settingsJson?.enabled))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری ناموفق بود')
    } finally {
      setLoading(false)
    }
  }, [scopeProjectId])

  useEffect(() => {
    void load()
  }, [load])

  async function invite(payload: { userId?: string; all?: boolean; remind?: boolean }) {
    setBusy(payload.all ? (payload.remind ? 'remind-all' : 'invite-all') : `invite-${payload.userId}`)
    setMessage(null)
    setCounts(null)
    try {
      const res = await fetch('/api/admin/telegram/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'ارسال دعوت ناموفق بود')
      setCounts(json.counts as InviteCounts)
      setMessage(
        `ارسال‌شده: ${json.counts.sent} · بدون ایمیل: ${json.counts.noEmail} · ناموفق: ${json.counts.failed} · متصل‌شده: ${json.counts.alreadyConnected}`
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال دعوت ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function copyLink(userId: string) {
    setBusy(`copy-${userId}`)
    try {
      const res = await fetch('/api/admin/telegram/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, createOnly: true }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'ساخت لینک ناموفق بود')
      await navigator.clipboard.writeText(json.link)
      setCopiedId(userId)
      setTimeout(() => setCopiedId(null), 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ساخت لینک ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function showQr(userId: string) {
    setBusy(`qr-${userId}`)
    try {
      const res = await fetch('/api/admin/telegram/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, createOnly: true }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'ساخت لینک ناموفق بود')
      setQrLink(json.link)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ساخت لینک ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function registerWebhook() {
    setBusy('webhook')
    setMessage(null)
    try {
      const res = await fetch('/api/admin/telegram/set-webhook', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'ثبت webhook ناموفق بود')
      const live = json.info as { url?: string; pendingUpdateCount?: number; lastErrorMessage?: string | null } | null
      setMessage(
        live?.url
          ? `webhook ثبت شد: ${live.url} · در انتظار: ${live.pendingUpdateCount ?? 0}`
          : `webhook ثبت شد: ${json.url} (خواندن وضعیت ناموفق: ${json.infoError ?? 'نامشخص'})`
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت webhook ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function toggleAdminAlerts() {
    const next = !adminAlerts
    setAdminAlerts(next)
    try {
      const res = await fetch('/api/admin/notification-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      })
      if (!res.ok) throw new Error('ذخیره تنظیمات ناموفق بود')
    } catch {
      setAdminAlerts(!next)
    }
  }

  if (loading) return <LoadingBlock label="در حال بارگذاری وضعیت تلگرام…" />
  if (error) return <ErrorBlock message={error} onRetry={() => window.location.reload()} />
  if (!data) return null

  return (
    <div className="max-w-[1400px] space-y-6">
      <PageHeader
        title="وضعیت اتصال تلگرام"
        description="هر عضو فقط با لینک شخصی و یک‌بارمصرف وصل می‌شود. لینک عمومی یکسان وجود ندارد."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={load} disabled={Boolean(busy)}>
              <RefreshCw className="h-4 w-4" />
              به‌روزرسانی
            </Button>
            <Button
              type="button"
              onClick={() => invite({ all: true })}
              disabled={Boolean(busy)}
            >
              {busy === 'invite-all' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              ارسال دعوت به همه
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => invite({ all: true, remind: true })}
              disabled={Boolean(busy)}
            >
              {busy === 'remind-all' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              یادآوری به نامتصل‌ها
            </Button>
          </div>
        }
      />

      {message ? (
        <div className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
          {counts ? null : null}
        </div>
      ) : null}

      {data.warnings?.length ? (
        <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">خطا در خواندن داده‌ها — آمار زیر قابل اعتماد نیست:</p>
          <ul className="mt-1 list-disc ps-5 text-xs">
            {data.warnings.map((warning) => (
              <li key={warning} dir="ltr">
                {warning}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.health ? <HealthCard health={data.health} /> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Users} label="کل اعضا" value={data.summary.total} />
        <StatCard icon={Check} label="متصل" value={data.summary.connected} tone="emerald" />
        <StatCard icon={Unplug} label="متصل‌نشده" value={data.summary.disconnected} tone="amber" />
      </div>

      <Card className="shadow-card">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">تنظیمات ربات</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <InfoRow label="ربات" value={data.telegram.botUsername ? `@${data.telegram.botUsername}` : '—'} />
            <InfoRow label="پیکربندی" value={data.telegram.configured ? 'آماده' : 'ناقص'} />
            <InfoRow label="کلید امنیتی webhook" value={data.telegram.webhookSecretSet ? 'تنظیم شده' : 'تنظیم نشده'} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={registerWebhook} disabled={Boolean(busy)}>
              {busy === 'webhook' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              ثبت webhook
            </Button>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={adminAlerts}
                onChange={toggleAdminAlerts}
                className="h-4 w-4 rounded border-slate-300"
              />
              اعلان ورود اعضا را برای ادمین‌ها هم بفرست
            </label>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-card overflow-hidden">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">اعضا</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">نام</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">پروژه</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">سمت</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">ایمیل</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">وضعیت</th>
                  <th className="px-4 py-3 text-end font-medium text-muted-foreground">اقدام‌ها</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((member) => (
                  <tr key={member.id} className="border-b last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium">{member.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {member.projects.length ? member.projects.join('، ') : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {member.roles.length ? (
                          member.roles.map((role) => (
                            <Badge key={role} variant="outline" className="text-xs font-normal">
                              {role}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </div>
                    </td>
                    <td dir="ltr" className="px-4 py-3 text-xs text-slate-600">
                      {member.contactEmail || member.email || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {member.connected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {member.enabled ? 'متصل' : 'متصل، خاموش'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                          متصل‌نشده
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => invite({ userId: member.id })}
                          disabled={Boolean(busy) || member.connected}
                          title="ارسال دعوت با ایمیل"
                        >
                          {busy === `invite-${member.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          دعوت
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => copyLink(member.id)}
                          disabled={Boolean(busy)}
                          title="ساخت و کپی لینک شخصی"
                        >
                          {copiedId === member.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          کپی لینک
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => showQr(member.id)}
                          disabled={Boolean(busy)}
                          title="نمایش QR لینک شخصی"
                        >
                          {busy === `qr-${member.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <QrCode className="h-3.5 w-3.5" />
                          )}
                          QR
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {qrLink ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-[14px] bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">QR لینک شخصی</p>
              <button type="button" onClick={() => setQrLink(null)} className="text-slate-500 hover:text-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* QR is rendered by an external image service; the link is one-time and short-lived. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrLink)}`}
              alt="QR"
              className="mx-auto h-64 w-64"
            />
            <p dir="ltr" className="mt-3 break-all text-center text-[11px] text-slate-500">
              {qrLink}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function HealthCard({ health }: { health: Health }) {
  const webhookUrl = health.webhook.url
  const webhookBroken = !webhookUrl || !health.webhook.matchesExpected
  const missingTables = health.tables.filter((t) => !t.exists)
  const envRows: Array<{ label: string; ok: boolean }> = [
    { label: 'TELEGRAM_BOT_TOKEN', ok: health.env.telegramBotToken },
    { label: 'TELEGRAM_BOT_USERNAME', ok: health.env.telegramBotUsername },
    { label: 'TELEGRAM_WEBHOOK_SECRET', ok: health.env.telegramWebhookSecret },
    { label: 'NEXT_PUBLIC_APP_URL', ok: health.env.appUrl },
    { label: 'CRON_SECRET', ok: health.env.cronSecret },
  ]

  return (
    <Card className="shadow-card">
      <CardHeader className="border-b bg-muted/20 pb-4">
        <CardTitle className="text-base font-semibold">چک‌لیست سلامت</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {webhookBroken ? (
          <div className="rounded-[10px] border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4" />
              webhook ثبت نشده یا آدرس آن درست نیست. ربات به هیچ پیامی پاسخ نمی‌دهد.
            </p>
            <p className="mt-1 text-xs">
              آدرس فعلی در تلگرام: <span dir="ltr">{webhookUrl || '(خالی)'}</span>
            </p>
            <p className="text-xs">
              آدرس لازم: <span dir="ltr">{health.expectedWebhookUrl}</span>
            </p>
            {health.webhook.error ? (
              <p dir="ltr" className="mt-1 text-xs">
                {health.webhook.error}
              </p>
            ) : null}
          </div>
        ) : null}

        {missingTables.length ? (
          <div className="rounded-[10px] border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            <p className="font-medium">جدول‌های migration 119 وجود ندارند:</p>
            <p dir="ltr" className="mt-1 text-xs">
              {missingTables.map((t) => t.name).join(', ')}
            </p>
            <p className="mt-1 text-xs">فایل database/119-telegram-notifications.sql را در Supabase اجرا کنید.</p>
          </div>
        ) : null}

        {health.tableCheckError ? (
          <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            بررسی جدول‌ها با information_schema انجام نشد (fallback استفاده شد):{' '}
            <span dir="ltr">{health.tableCheckError}</span>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[10px] border border-slate-200 px-3 py-2">
            <p className="mb-1 text-[11px] text-slate-500">متغیرهای محیطی</p>
            <ul className="space-y-1 text-xs">
              {envRows.map((row) => (
                <li key={row.label} className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="text-slate-700">
                    {row.label}
                  </span>
                  <span className={row.ok ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                    {row.ok ? 'هست' : 'نیست'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[10px] border border-slate-200 px-3 py-2">
            <p className="mb-1 text-[11px] text-slate-500">جدول‌های دیتابیس</p>
            <ul className="space-y-1 text-xs">
              {health.tables.map((table) => (
                <li key={table.name} className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="text-slate-700">
                    {table.name}
                  </span>
                  <span className={table.exists ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                    {table.exists ? 'هست' : 'نیست'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-[10px] border border-slate-200 px-3 py-2">
          <p className="mb-1 text-[11px] text-slate-500">webhook</p>
          <div className="grid gap-2 text-xs sm:grid-cols-3">
            <p className="truncate">
              آدرس: <span dir="ltr">{webhookUrl || '(خالی)'}</span>
            </p>
            <p>
              آدرس درست:{' '}
              <span className={health.webhook.matchesExpected ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                {health.webhook.matchesExpected ? 'بله' : 'نه'}
              </span>
            </p>
            <p>
              در انتظار: {health.webhook.pendingUpdateCount.toLocaleString('fa-IR-u-nu-latn')}
            </p>
          </div>
          {health.webhook.lastErrorMessage ? (
            <p dir="ltr" className="mt-1 text-xs text-red-700">
              last_error_message: {health.webhook.lastErrorMessage}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">last_error_message: (خالی)</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = 'slate',
}: {
  icon: typeof Users
  label: string
  value: number
  tone?: 'slate' | 'emerald' | 'amber'
}) {
  const toneClass =
    tone === 'emerald'
      ? 'bg-emerald-100 text-emerald-700'
      : tone === 'amber'
        ? 'bg-amber-100 text-amber-700'
        : 'bg-primary/10 text-primary'
  return (
    <Card className="shadow-card">
      <CardContent className="flex items-center gap-4 pt-5">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneClass}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value.toLocaleString('fa-IR-u-nu-latn')}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-slate-200 px-3 py-2">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p dir="ltr" className="mt-0.5 truncate text-sm font-medium text-slate-800">
        {value}
      </p>
    </div>
  )
}
