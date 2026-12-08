/**
 * @file shared/types/dashboard.ts
 * @purpose تعاریف نوع — زیرساخت مشترک سامانه (dashboard)
 * @safe-to-edit CAREFUL
 * @affects زیرساخت مشترک سامانه
 * @depends-on shared/types/admin, shared/lib/dashboard/roles
 */

import type { AdminProject, MemberPositionSummary } from '@/shared/types/admin'
import type { SiteRoleKey } from '@/shared/lib/dashboard/roles'

export interface DashboardUserContext {
  userId: string
  email: string
  fullName: string
  isFirstLogin: boolean
  isSystemAdmin: boolean
  primaryRole: SiteRoleKey | null
  positionKeys: string[]
  projects: DashboardProjectContext[]
  activeProjectId: string | null
}

/** Admin preview: which position dashboard the header currently shows. */
export interface ViewAsHeaderInfo {
  roleKey: string
  roleLabel: string
  projectId: string
  projectName: string
  /** Signed-in admin — the header keeps showing this name while previewing. */
  adminName: string
}

export interface DashboardProjectContext {
  project: AdminProject
  memberId: string
  positions: MemberPositionSummary[]
}

export interface WidgetRenderContext {
  user: DashboardUserContext
  projectId: string | null
}

export interface DailyReportDraft {
  projectId: string
  description: string
  imageFile: File | null
  imagePreviewUrl: string | null
  activityType: string
  workforceCount: number
  supervisorSummary: string
  imageUrl: string | null
  storagePath: string | null
}

export type DailyReportStep = 'compose' | 'review' | 'done'
