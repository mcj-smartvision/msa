/**
 * @file features/notifications/components/notification-logs-page.tsx
 * @purpose تاریخچهٔ اعلان‌ها برای ادمین
 * @safe-to-edit CAREFUL
 * @affects لاگ اعلان‌ها
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { PageHeader, LoadingBlock } from '@/features/admin/components/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'

interface LogRow {
  id: string
  recipient_id: string
  recipientName?: string
  event_type: string
  status: 'pending' | 'sent' | 'failed'
  attempts: number
  last_error: string | null
  created_at: string
  sent_at: string | null
}

const STATUS_STYLE: Record<string, string> = {
  sent: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-amber-100 text-amber-800',
  failed: 'bg-red-100 text-red-700',
}

const STATUS_LABEL: Record<string, string> = {
  sent: 'ارسال‌شده',
  pending: 'در صف',
  failed: 'ناموفق',
}

export function NotificationLogsPage() {
  const [rows, setRows] = useState<LogRow[]>([])
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const query = status ? `?status=${status}` : ''
      const res = await fetch(`/api/admin/notifications/logs${query}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'بارگذاری ناموفق بود')
      setRows(json.items ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری ناموفق بود')
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <LoadingBlock label="در حال بارگذاری تاریخچه…" />

  return (
    <div className="max-w-[1300px] space-y-6">
      <PageHeader
        title="تاریخچهٔ اعلان‌ها"
        description="وضعیت هر ارسال: ارسال‌شده، در صف یا ناموفق."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 rounded-[8px] border border-slate-300 bg-white px-2 text-sm"
            >
              <option value="">همه</option>
              <option value="sent">ارسال‌شده</option>
              <option value="pending">در صف</option>
              <option value="failed">ناموفق</option>
            </select>
            <Button type="button" variant="outline" onClick={load}>
              <RefreshCw className="h-4 w-4" />
              به‌روزرسانی
            </Button>
          </div>
        }
      />

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <Card className="shadow-card overflow-hidden">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-base font-semibold">آخرین اعلان‌ها</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">گیرنده</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">رویداد</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">وضعیت</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">تلاش</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">خطا</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">زمان</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      اعلانی ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="border-b last:border-0 hover:bg-muted/20">
                      <td className="px-4 py-3">{row.recipientName ?? row.recipient_id}</td>
                      <td className="px-4 py-3 text-xs">{row.event_type}</td>
                      <td className="px-4 py-3">
                        <Badge className={STATUS_STYLE[row.status]}>{STATUS_LABEL[row.status] ?? row.status}</Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{row.attempts}</td>
                      <td className="max-w-[240px] truncate px-4 py-3 text-xs text-red-600" title={row.last_error ?? ''}>
                        {row.last_error ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(row.created_at).toLocaleString('fa-IR')}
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
