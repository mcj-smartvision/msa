/**
 * @file shared/lib/supabase/server.ts
 * @purpose منطق دامنه — زیرساخت مشترک سامانه (server)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/lib/request-cache, @supabase/ssr, next/headers
 */

import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { requestCache } from '@/shared/lib/request-cache'

export function createClient() {
  const cookieStore = cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch { /* Server Component */ }
        },
      },
    }
  )
}

export interface RequestAuth {
  supabase: SupabaseClient
  user: User | null
}

/**
 * Supabase client and signed-in user for the current request.
 * Built once per request: the layout and the page share the same result.
 */
export const getRequestAuth = requestCache(async (): Promise<RequestAuth> => {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
})
