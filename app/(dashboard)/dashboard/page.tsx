/**
 * @file app/(dashboard)/dashboard/page.tsx
 * @purpose کامپوننت UI — مسیرها و layout (page)
 * @safe-to-edit CAREFUL
 * @affects مسیرها و layout
 * @depends-on shared/lib/supabase/server, shared/lib/dashboard/user-context, shared/lib/dashboard/redirect, features/dashboard/components/dashboard-client
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { fetchDashboardUserContext } from '@/shared/lib/dashboard/user-context'
import { resolveViewAsMember } from '@/shared/lib/dashboard/view-as'
import { resolvePostLoginPath } from '@/shared/lib/dashboard/redirect'
import { DashboardClient } from '@/features/dashboard/components/dashboard-client'

export default async function DashboardPage() {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) redirect('/login')

  const viewAs = await resolveViewAsMember(supabase, user.id)
  const context = await fetchDashboardUserContext(
    supabase,
    viewAs?.userId ?? user.id,
    viewAs?.email || user.email,
    viewAs ? viewAs.projectId : undefined
  )
  const postLogin = resolvePostLoginPath(context)

  if (postLogin === '/first-login') redirect('/first-login')
  if (postLogin === '/admin' && context.projects.length === 0) redirect('/admin')
  // Role users land on their own dashboard, not the generic hub
  if (postLogin !== '/dashboard') redirect(postLogin)

  return <DashboardClient initialContext={context} />
}
