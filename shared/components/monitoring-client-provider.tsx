'use client'

import React, { useEffect } from 'react'
import { MonitoringErrorBoundary, installGlobalErrorHandler } from './monitoring-error-boundary'

export function MonitoringClientProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    installGlobalErrorHandler()
  }, [])
  return <MonitoringErrorBoundary>{children}</MonitoringErrorBoundary>
}
