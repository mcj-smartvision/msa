/**
 * @file app/(dashboard)/admin/notifications/rules/page.tsx
 * @purpose صفحهٔ قوانین اعلان
 * @safe-to-edit CAREFUL
 * @affects قوانین اعلان
 */

import { Suspense } from 'react'
import { NotificationRulesPage } from '@/features/notifications/components/notification-rules-page'
import { LoadingBlock } from '@/features/admin/components/shared'

export default function NotificationRulesRoute() {
  return (
    <Suspense fallback={<LoadingBlock label="در حال بارگذاری…" />}>
      <NotificationRulesPage />
    </Suspense>
  )
}
