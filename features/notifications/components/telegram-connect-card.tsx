/**
 * @file features/notifications/components/telegram-connect-card.tsx
 * @purpose کارت اتصال تلگرام در پروفایل کاربر
 * @safe-to-edit CAREFUL
 * @affects اتصال تلگرام
 * @depends-on features/notifications/lib/config, shared/components/ui/*
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, Copy, ExternalLink, Loader2, Send, Unplug } from 'lucide-react'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { USER_PREFERENCE_EVENTS } from '@/features/notifications/lib/config'

type Status = {
  configured: boolean
  botUsername: string
  connected: boolean
  notificationsEnabled: boolean
  chatIdMasked: string | null
  preferences: Record<string, boolean>
  connectedAt: string | null
}

const PREF_LABELS: Record<string, string> = {
  daily_report: 'گزارش روزانهٔ کارگاه',
  purchase_request: 'درخواست خرید',
  safety_report: 'گزارش ایمنی',
  login: 'اعلان ورود به حساب',
  broadcast: 'پیام همگانی',
}

export function TelegramConnectCard() {
  const [status, setStatus] = useState<Status | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/telegram/status', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'بارگذاری وضعیت ناموفق بود')
      setStatus(data as Status)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری وضعیت ناموفق بود')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function connect() {
    setBusy('connect')
    setError(null)
    setLink(null)
    try {
      const res = await fetch('/api/telegram/connect', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'ساخت لینک اتصال ناموفق بود')
      setLink(data.link)
      window.open(data.link, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ساخت لینک اتصال ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function disconnect() {
    if (!window.confirm('اتصال تلگرام قطع شود؟ دیگر اعلانی دریافت نمی‌کنید.')) return
    setBusy('disconnect')
    setError(null)
    try {
      const res = await fetch('/api/telegram/disconnect', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'قطع اتصال ناموفق بود')
      setLink(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'قطع اتصال ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function savePreferences(patch: {
    notificationsEnabled?: boolean
    preferences?: Record<string, boolean>
  }) {
    setBusy('prefs')
    setError(null)
    try {
      const res = await fetch('/api/telegram/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'ذخیره تنظیمات ناموفق بود')
      setStatus((current) => {
        if (!current) return current
        return {
          ...current,
          notificationsEnabled:
            typeof patch.notificationsEnabled === 'boolean'
              ? patch.notificationsEnabled
              : current.notificationsEnabled,
          preferences: { ...current.preferences, ...(patch.preferences ?? {}) },
        }
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره تنظیمات ناموفق بود')
    } finally {
      setBusy(null)
    }
  }

  async function copyLink() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* ignore */
    }
  }

  return (
    <Card className="rounded-[12px] border-slate-200 shadow-none">
      <CardHeader className="border-b border-slate-100 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Send className="h-4 w-4" />
          اتصال تلگرام
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری…
          </p>
        ) : null}

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        {!loading && status && !status.configured ? (
          <p className="text-sm text-slate-500">
            ربات تلگرام روی سرور پیکربندی نشده است. بعد از تنظیم متغیرهای محیطی دوباره تلاش کنید.
          </p>
        ) : null}

        {!loading && status?.configured && !status.connected ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              برای دریافت اعلان‌ها، حساب خود را به ربات <span dir="ltr">@{status.botUsername}</span> وصل کنید.
            </p>
            <Button type="button" onClick={connect} disabled={busy === 'connect'}>
              {busy === 'connect' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              اتصال تلگرام
            </Button>
            {link ? (
              <div className="space-y-2 rounded-[10px] border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-600">
                  اگر تلگرام باز نشد، این لینک یک‌بارمصرف را باز کنید (۱۰ دقیقه اعتبار):
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="min-w-0 flex-1 truncate text-xs text-blue-600 hover:underline"
                  >
                    {link}
                  </a>
                  <Button type="button" size="sm" variant="outline" onClick={copyLink}>
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'کپی شد' : 'کپی'}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {!loading && status?.connected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-2">
              <div className="flex items-center gap-2 text-sm text-emerald-800">
                <Check className="h-4 w-4" />
                متصل به تلگرام
                {status.chatIdMasked ? (
                  <span dir="ltr" className="font-mono text-xs text-emerald-700">
                    ({status.chatIdMasked})
                  </span>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={disconnect}
                disabled={busy === 'disconnect'}
              >
                <Unplug className="h-3.5 w-3.5" />
                قطع اتصال
              </Button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-slate-200 px-3 py-2">
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <Bell className="h-4 w-4" />
                همهٔ اعلان‌ها
              </div>
              <Switch
                checked={status.notificationsEnabled}
                disabled={busy === 'prefs'}
                onChange={(checked) => savePreferences({ notificationsEnabled: checked })}
              />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">هر نوع اعلان</p>
              {USER_PREFERENCE_EVENTS.map((event) => {
                const checked = status.preferences[event] !== false
                return (
                  <div
                    key={event}
                    className="flex items-center justify-between gap-3 rounded-[8px] px-1 py-1.5"
                  >
                    <span className="text-sm text-slate-700">{PREF_LABELS[event] ?? event}</span>
                    <Switch
                      checked={checked}
                      disabled={busy === 'prefs' || !status.notificationsEnabled}
                      onChange={(next) => savePreferences({ preferences: { [event]: next } })}
                    />
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}

        {!loading && status?.configured ? (
          <p className="flex items-center gap-1 text-[11px] text-slate-400">
            <ExternalLink className="h-3 w-3" />
            برای قطع کامل، در ربات پیام <span dir="ltr">/stop</span> هم کار می‌کند.
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Switch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-emerald-600' : 'bg-slate-300'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-0.5' : 'translate-x-4'
        }`}
      />
    </button>
  )
}
