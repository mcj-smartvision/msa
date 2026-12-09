/**
 * @file app/(dashboard)/admin/telegram/page.tsx
 * @purpose صفحهٔ وضعیت اتصال تلگرام
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین تلگرام
 */

import { Suspense } from 'react'
import { AdminTelegramPage } from '@/features/notifications/components/admin-telegram-page'
import { LoadingBlock } from '@/features/admin/components/shared'

export default function AdminTelegramRoute() {
  return (
    <Suspense fallback={<LoadingBlock label="در حال بارگذاری…" />}>
      <AdminTelegramPage />
    </Suspense>
  )
}
