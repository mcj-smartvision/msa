/**
 * @file features/finance/components/accountant-dashboard.tsx
 * @purpose کامپوننت UI — حسابداری، هزینه،overhead و صورت‌وضعیت (accountant-dashboard)
 * @safe-to-edit CAREFUL
 * @affects حسابداری، هزینه،overhead و صورت‌وضعیت
 * @depends-on shared/components/i18n/locale-provider, features/admin/components/shared, features/finance/components/overhead-costs-matrix, features/finance/components/overhead-per-capita-table, features/finance/components/contractor-workshop-costs, features/finance/components/live-workshop-costs, features/finance/components/employer-purchases, shared/lib/i18n/accountant, shared/lib/utils, shared/types/dashboard
 */

'use client'

import { isFaLocale } from '@/shared/lib/i18n/pick-messages'

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocale } from '@/shared/components/i18n/locale-provider'
import { EmptyState, PageHeader } from '@/features/admin/components/shared'
import { OverheadCostsMatrix } from '@/features/finance/components/overhead-costs-matrix'
import { OverheadPerCapitaTable } from '@/features/finance/components/overhead-per-capita-table'
import { ContractorWorkshopCosts } from '@/features/finance/components/contractor-workshop-costs'
import { LiveWorkshopCosts } from '@/features/finance/components/live-workshop-costs'
import { EmployerPurchases } from '@/features/finance/components/employer-purchases'
import { getAccountantMessages } from '@/shared/lib/i18n/accountant'
import { COSTS_DASHBOARD_COPY } from '@/features/finance/config'
import { cn } from '@/shared/lib/utils'
import type { DashboardUserContext } from '@/shared/types/dashboard'
import { useSyncedProjectId } from '@/shared/hooks/use-synced-project-id'

interface AccountantDashboardProps {
  initialContext: DashboardUserContext
  projectOptions: { id: string; name: string }[]
  initialProjectId: string | null
  canEdit?: boolean
}

type AccountantTab = 'live-costs' | 'overhead' | 'contractor-costs' | 'overhead-per-capita' | 'employer-purchases'

export function AccountantDashboard({
  projectOptions,
  initialProjectId,
}: AccountantDashboardProps) {
  const { locale, dir } = useLocale()
  const t = getAccountantMessages(locale)
  const fa = isFaLocale(locale)
  const projectId = useSyncedProjectId(initialProjectId)

  const [tab, setTab] = useState<AccountantTab>('live-costs')
  // A tab is mounted the first time it opens and then stays mounted (hidden),
  // so its form state survives. Before this, all five tabs mounted at once and
  // each fired its own heavy API call on page open.
  const [mountedTabs, setMountedTabs] = useState<Set<AccountantTab>>(
    () => new Set<AccountantTab>(['live-costs'])
  )
  // Each tab keeps its own counter. A counter only goes up, and only while that
  // tab is visible, so a hidden tab does not refetch and a reopened tab does.
  const [tabTokens, setTabTokens] = useState<Record<AccountantTab, number>>({
    'live-costs': 0,
    overhead: 0,
    'overhead-per-capita': 0,
    'contractor-costs': 0,
    'employer-purchases': 0,
  })
  const tabRef = useRef<AccountantTab>(tab)
  tabRef.current = tab
  const refreshTimer = useRef<number | null>(null)

  const bumpTab = useCallback((name: AccountantTab) => {
    setTabTokens((prev) => ({ ...prev, [name]: prev[name] + 1 }))
  }, [])

  const selectTab = (next: AccountantTab) => {
    const alreadyMounted = mountedTabs.has(next)
    setTab(next)
    tabRef.current = next
    if (!alreadyMounted) {
      setMountedTabs((prev) => {
        if (prev.has(next)) return prev
        const copy = new Set(prev)
        copy.add(next)
        return copy
      })
    } else if (next !== tab) {
      // Reopening a tab shows fresh data; its first mount already fetched.
      bumpTab(next)
    }
  }

  useEffect(() => {
    const refresh = () => {
      const now = Date.now()
      if (refreshTimer.current != null && now - refreshTimer.current < 2000) return
      refreshTimer.current = now
      bumpTab(tabRef.current)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [bumpTab])

  if (projectOptions.length === 0) {
    return <EmptyState title={t.title} description={t.noProject} />
  }

  return (
    <div className="space-y-8" dir={dir}>
      <PageHeader
        title={t.title}
        description={
          tab === 'live-costs'
            ? t.liveCostsDescription
            : tab === 'contractor-costs'
              ? t.contractorCostsDescription
              : tab === 'overhead-per-capita'
                ? t.overheadPerCapitaDescription
                : tab === 'employer-purchases'
                  ? t.employerPurchasesDescription
                  : t.overheadDescription
        }
      />

      <nav className="flex flex-wrap gap-2 pb-1" role="tablist" aria-label={t.title}>
        <TabButton active={tab === 'live-costs'} onClick={() => selectTab('live-costs')}>
          {t.liveCostsTab}
        </TabButton>
        <TabButton active={tab === 'overhead'} onClick={() => selectTab('overhead')}>
          {t.overheadTab}
        </TabButton>
        <TabButton active={tab === 'contractor-costs'} onClick={() => selectTab('contractor-costs')}>
          {t.contractorCostsTab}
        </TabButton>
        <TabButton
          active={tab === 'overhead-per-capita'}
          onClick={() => selectTab('overhead-per-capita')}
        >
          {t.overheadPerCapitaTab}
        </TabButton>
        <TabButton active={tab === 'employer-purchases'} onClick={() => selectTab('employer-purchases')}>
          {t.employerPurchasesTab}
        </TabButton>
      </nav>

      {mountedTabs.has('live-costs') ? (
        <div className={tab === 'live-costs' ? undefined : 'hidden'}>
          <LiveWorkshopCosts fa={fa} projectId={projectId} refreshToken={tabTokens['live-costs']} />
        </div>
      ) : null}
      {mountedTabs.has('overhead') ? (
        <div className={tab === 'overhead' ? undefined : 'hidden'}>
          <OverheadCostsMatrix fa={fa} projectId={projectId} refreshToken={tabTokens.overhead} />
        </div>
      ) : null}
      {mountedTabs.has('overhead-per-capita') ? (
        <div className={tab === 'overhead-per-capita' ? undefined : 'hidden'}>
          <PerCapitaTabErrorBoundary fa={fa}>
            <OverheadPerCapitaTable fa={fa} projectId={projectId} refreshToken={tabTokens['overhead-per-capita']} />
          </PerCapitaTabErrorBoundary>
        </div>
      ) : null}
      {mountedTabs.has('contractor-costs') ? (
        <div className={tab === 'contractor-costs' ? undefined : 'hidden'}>
          <ContractorWorkshopCosts fa={fa} projectId={projectId} refreshToken={tabTokens['contractor-costs']} />
        </div>
      ) : null}
      {mountedTabs.has('employer-purchases') ? (
        <div className={tab === 'employer-purchases' ? undefined : 'hidden'}>
          <EmployerPurchases projectId={projectId} refreshToken={tabTokens['employer-purchases']} />
        </div>
      ) : null}
    </div>
  )
}

class PerCapitaTabErrorBoundary extends Component<
  { fa: boolean; children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null }

  static getDerivedStateFromError(error: Error) {
    return { error: error.message || 'render-error' }
  }

  render() {
    if (this.state.error) {
      return (
        <p className="text-sm text-red-600">
          {this.props.fa
            ? COSTS_DASHBOARD_COPY.perCapitaFailed(this.state.error)
            : COSTS_DASHBOARD_COPY.perCapitaFailedEn(this.state.error)}
        </p>
      )
    }
    return this.props.children
  }
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition',
        active
          ? 'bg-orange-500 text-white'
          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
      )}
    >
      {children}
    </button>
  )
}
