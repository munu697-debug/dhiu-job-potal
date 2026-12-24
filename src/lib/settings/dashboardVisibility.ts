import { supabase } from '../supabase/client'
import type { AccountRole } from '../../features/auth/types'
import type { OpportunityType } from '../../types/opportunity'

export type DashboardUserKey = 'pg_student' | 'degree_student' | 'hudawi' | 'zahrawiyya'
export type DashboardFeatureKey = 'job' | 'idsep' | 'exchange' | 'training'

export type UserFeatureVisibility = Record<DashboardFeatureKey, boolean>
export type DashboardVisibilityConfig = Record<DashboardUserKey, UserFeatureVisibility>

export const DASHBOARD_USER_OPTIONS: { key: DashboardUserKey; label: string; description: string }[] = [
  { key: 'pg_student', label: 'PG Student', description: 'Postgraduate student dashboard' },
  { key: 'degree_student', label: 'UG Student', description: 'Undergraduate degree student dashboard' },
  { key: 'hudawi', label: 'Hudawi', description: 'Hudawi graduate dashboard' },
  { key: 'zahrawiyya', label: 'Zahrawiyya', description: 'Zahrawiyya graduate dashboard' },
]

export const DASHBOARD_FEATURE_OPTIONS: { key: DashboardFeatureKey; label: string }[] = [
  { key: 'job', label: 'Jobs' },
  { key: 'idsep', label: 'IDSEP' },
  { key: 'exchange', label: 'Academic Exchange' },
  { key: 'training', label: 'Training Programme' },
]

export const DEFAULT_DASHBOARD_VISIBILITY: DashboardVisibilityConfig = {
  pg_student: { job: false, idsep: false, exchange: true, training: false },
  degree_student: { job: false, idsep: true, exchange: true, training: false },
  hudawi: { job: true, idsep: false, exchange: false, training: true },
  zahrawiyya: { job: true, idsep: false, exchange: false, training: true },
}

const SETTING_KEY = 'dashboard_visibility'
const LOCAL_STORAGE_KEY = 'dhiu_dashboard_visibility_v1'
export const DASHBOARD_VISIBILITY_EVENT = 'dashboard-visibility-updated'

export function resolveDashboardUserKey(
  role: AccountRole | null,
  isZahrawiyya: boolean,
): DashboardUserKey | null {
  if (role === 'hudawi') return isZahrawiyya ? 'zahrawiyya' : 'hudawi'
  if (role === 'degree_student') return 'degree_student'
  if (role === 'pg_student') return 'pg_student'
  return null
}

export function isOpportunityEnabledByVisibility(
  visibility: DashboardVisibilityConfig,
  role: AccountRole | null,
  isZahrawiyya: boolean,
  opportunityType: OpportunityType,
): boolean {
  const userKey = resolveDashboardUserKey(role, isZahrawiyya)
  if (!userKey) return false
  const userVis = visibility[userKey]
  if (opportunityType === 'job') return userVis.job
  if (opportunityType === 'exchange') return userVis.exchange
  if (opportunityType === 'dora') return userVis.training
  return false
}

export function normalizeDashboardVisibility(raw: unknown): DashboardVisibilityConfig {
  const result: DashboardVisibilityConfig = {
    pg_student: { ...DEFAULT_DASHBOARD_VISIBILITY.pg_student },
    degree_student: { ...DEFAULT_DASHBOARD_VISIBILITY.degree_student },
    hudawi: { ...DEFAULT_DASHBOARD_VISIBILITY.hudawi },
    zahrawiyya: { ...DEFAULT_DASHBOARD_VISIBILITY.zahrawiyya },
  }

  if (!raw || typeof raw !== 'object') return result
  const record = raw as Record<string, unknown>

  for (const { key: userKey } of DASHBOARD_USER_OPTIONS) {
    const userRaw = record[userKey]
    if (!userRaw || typeof userRaw !== 'object') continue
    const userRecord = userRaw as Record<string, unknown>
    for (const { key: featureKey } of DASHBOARD_FEATURE_OPTIONS) {
      if (typeof userRecord[featureKey] === 'boolean') {
        result[userKey][featureKey] = userRecord[featureKey] as boolean
      }
    }
  }

  return result
}

function readCachedVisibility(): DashboardVisibilityConfig | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return null
    return normalizeDashboardVisibility(JSON.parse(raw))
  } catch {
    return null
  }
}

function writeCachedVisibility(config: DashboardVisibilityConfig) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage errors
  }
}

export async function loadDashboardVisibility(): Promise<DashboardVisibilityConfig> {
  if (!supabase) {
    return readCachedVisibility() ?? normalizeDashboardVisibility(null)
  }

  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', SETTING_KEY)
    .maybeSingle()

  if (error || !data?.value) {
    return readCachedVisibility() ?? normalizeDashboardVisibility(null)
  }

  const normalized = normalizeDashboardVisibility(data.value)
  writeCachedVisibility(normalized)
  return normalized
}

export async function saveDashboardVisibility(config: DashboardVisibilityConfig): Promise<void> {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const normalized = normalizeDashboardVisibility(config)
  const { error } = await supabase.rpc('admin_update_setting', {
    p_key: SETTING_KEY,
    p_value: normalized,
  })
  if (error) throw new Error(error.message)
  writeCachedVisibility(normalized)
  window.dispatchEvent(new Event(DASHBOARD_VISIBILITY_EVENT))
}
