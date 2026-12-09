/**
 * @file app/(dashboard)/admin/notifications/logs/page.tsx
 * @purpose صفحهٔ تاریخچهٔ اعلان‌ها
 * @safe-to-edit CAREFUL
 * @affects لاگ اعلان‌ها
 */

import { Suspense } from 'react'
import { NotificationLogsPage } from '@/features/notifications/components/notification-logs-page'
import { LoadingBlock } from '@/features/admin/components/shared'

export default function NotificationLogsRoute() {
  return (
    <Suspense fallback={<LoadingBlock label="در حال بارگذاری…" />}>
      <NotificationLogsPage />
    </Suspense>
  )
}
