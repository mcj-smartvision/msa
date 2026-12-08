import { type NextRequest } from 'next/server'
import { updateSession } from '@/shared/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Skip Next.js internals (incl. webpack-hmr WebSocket) and every static file
     * (any path whose last segment has an extension), so assets such as the
     * face-api models never pay for a Supabase auth round trip.
     * Running middleware on HMR upgrades breaks dev mode (bind/setHeader errors).
     */
    '/((?!_next|.*\\.[a-zA-Z0-9]+$).*)',
  ],
}
