'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/shared/lib/supabase/client'

/** روی صفحه مرکز پایش: با رویداد جدید Realtime، داده سرور دوباره خوانده شود. */
export function MonitoringRealtimeRefresh() {
  const timer = useRef<number | null>(null)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('monitoring-center-page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'monitoring_events' }, () => {
        if (timer.current != null) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => {
          timer.current = null
          window.dispatchEvent(new Event('monitoring:changed'))
        }, 600)
      })
      .subscribe()

    return () => {
      if (timer.current != null) window.clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [])

  return null
}
