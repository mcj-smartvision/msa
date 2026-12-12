/**
 * @file app/(dashboard)/dashboard/hse/layout.tsx
 * @purpose کامپوننت UI — مسیرها و layout (layout)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/load-role-page, features/schedule/lib/access, features/hse/components/hse-shell
 */

import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { loadRolePageData } from '@/shared/lib/dashboard/load-role-page'
import { requireRolePageAccess } from '@/shared/lib/dashboard/role-page-guard'
import { HseShell } from '@/features/hse/components/hse-shell'

export default async function HseLayout({ children }: { children: ReactNode }) {
  const { context, viewAs } = await loadRolePageData()

  if (context.isFirstLogin) redirect('/first-login')
  requireRolePageAccess(context, viewAs, '/dashboard/hse', { dashboard: 'hse' })

  return <HseShell>{children}</HseShell>
}
