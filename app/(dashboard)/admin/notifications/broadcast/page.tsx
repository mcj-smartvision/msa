/**
 * @file app/(dashboard)/admin/notifications/broadcast/page.tsx
 * @purpose صفحهٔ پیام همگانی
 * @safe-to-edit CAREFUL
 * @affects پیام همگانی
 */

import { Suspense } from 'react'
import { NotificationBroadcastPage } from '@/features/notifications/components/notification-broadcast-page'
import { LoadingBlock } from '@/features/admin/components/shared'

export default function NotificationBroadcastRoute() {
  return (
    <Suspense fallback={<LoadingBlock label="در حال بارگذاری…" />}>
      <NotificationBroadcastPage />
    </Suspense>
  )
}
