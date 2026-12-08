/**
 * @file features/admin/components/view-as-banner.tsx
 * @purpose کامپوننت UI — نوار پایین صفحه: ورود به عنوان ادمین و مشاهده داشبورد سمت
 * @safe-to-edit CAREFUL
 * @affects کنترل سنتر و داشبورد نقش‌ها
 * @depends-on shared/types/dashboard, features/admin/lib/view-as-copy
 */

'use client'

import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import type { ViewAsHeaderInfo } from '@/shared/types/dashboard'
import { VIEW_AS_ACCOUNT_COPY as copy } from '@/features/admin/lib/view-as-copy'

/** Bottom strip: admin session + which position dashboard is being previewed. */
export function ViewAsBanner({ viewAs }: { viewAs: ViewAsHeaderInfo }) {
  const [busy, setBusy] = useState(false)

  async function exitPreview() {
    setBusy(true)
    try {
      await fetch('/api/admin/view-as', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleKey: null }),
      })
    } finally {
      window.location.assign('/admin')
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-white/10 bg-slate-900/95 text-white backdrop-blur">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-[12px]">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
          <span className="font-semibold">{copy.adminSession}</span>
          {viewAs.adminName ? <span className="text-white/80">· {viewAs.adminName}</span> : null}
          <span className="truncate text-white/70">
            · {copy.viewingAs(viewAs.roleLabel, viewAs.projectName)}
          </span>
        </div>
        <button
          type="button"
          onClick={exitPreview}
          disabled={busy}
          className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
        >
          {copy.backToControl}
        </button>
      </div>
    </div>
  )
}
