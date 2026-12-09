/**
 * @file features/notifications/lib/access.ts
 * @purpose بررسی دسترسی ادمین برای مسیرهای اعلان
 * @safe-to-edit CAREFUL
 * @affects پنل ادمین اعلان‌ها
 * @depends-on features/admin/lib/access
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isSystemAdmin } from '@/features/admin/lib/access'

export interface AdminUser {
  id: string
  email: string | null
}

/** Returns the signed-in admin, or null. Callers answer 401/403. */
export async function getAdminUser(client: SupabaseClient): Promise<AdminUser | null> {
  const result = await client.auth.getUser()
  const user = result.data.user
  if (!user) return null
  const admin = await isSystemAdmin(client, user.id)
  if (!admin) return null
  return { id: user.id, email: user.email ?? null }
}
