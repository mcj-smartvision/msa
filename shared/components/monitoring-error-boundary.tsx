'use client'

import React from 'react'

interface Props {
  children: React.ReactNode
}

interface State {
  hasError: boolean
}

export class MonitoringErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    try {
      const payload = {
        message: error?.message ?? 'Unknown error',
        stack: error?.stack ?? '',
        url: typeof window !== 'undefined' ? window.location.href : '',
        userId: 'anon',
      }
      fetch('/api/monitoring/client-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {})
    } catch {
      /* ignore */
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 text-center text-sm text-slate-500">
          خطایی رخ داد. صفحه را تازه کنید.
        </div>
      )
    }
    return this.props.children
  }
}

export function installGlobalErrorHandler() {
  if (typeof window === 'undefined') return
  window.onerror = (message, source, lineno, colno, error) => {
    try {
      fetch('/api/monitoring/client-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: String(message),
          stack: error?.stack ?? `${source}:${lineno}:${colno}`,
          url: window.location.href,
          userId: 'anon',
        }),
        keepalive: true,
      }).catch(() => {})
    } catch {
      /* ignore */
    }
    return false
  }
  window.addEventListener('unhandledrejection', (event) => {
    try {
      fetch('/api/monitoring/client-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: String(event.reason?.message ?? event.reason ?? 'Unhandled rejection'),
          stack: event.reason?.stack ?? '',
          url: window.location.href,
          userId: 'anon',
        }),
        keepalive: true,
      }).catch(() => {})
    } catch {
      /* ignore */
    }
  })
}
