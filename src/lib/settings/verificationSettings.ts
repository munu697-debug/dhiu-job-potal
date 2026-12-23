import { supabase } from '../supabase/client'

export interface VerificationSettings {
  userVerificationRequired: boolean
  institutionVerificationRequired: boolean
}

export const DEFAULT_VERIFICATION_SETTINGS: VerificationSettings = {
  userVerificationRequired: true,
  institutionVerificationRequired: true,
}

const SETTING_KEY = 'verification_settings'
const LOCAL_STORAGE_KEY = 'dhiu_verification_settings_v1'
export const VERIFICATION_SETTINGS_EVENT = 'verification-settings-updated'

export function normalizeVerificationSettings(raw: unknown): VerificationSettings {
  const result: VerificationSettings = { ...DEFAULT_VERIFICATION_SETTINGS }
  if (!raw || typeof raw !== 'object') return result
  const record = raw as Record<string, unknown>
  if (typeof record.userVerificationRequired === 'boolean') {
    result.userVerificationRequired = record.userVerificationRequired
  }
  if (typeof record.institutionVerificationRequired === 'boolean') {
    result.institutionVerificationRequired = record.institutionVerificationRequired
  }
  return result
}

function readCachedVerificationSettings(): VerificationSettings | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return null
    return normalizeVerificationSettings(JSON.parse(raw))
  } catch {
    return null
  }
}

function writeCachedVerificationSettings(settings: VerificationSettings) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage errors
  }
}

export async function loadVerificationSettings(): Promise<VerificationSettings> {
  if (!supabase) {
    return readCachedVerificationSettings() ?? { ...DEFAULT_VERIFICATION_SETTINGS }
  }

  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', SETTING_KEY)
    .maybeSingle()

  if (error || !data?.value) {
    return readCachedVerificationSettings() ?? { ...DEFAULT_VERIFICATION_SETTINGS }
  }

  const normalized = normalizeVerificationSettings(data.value)
  writeCachedVerificationSettings(normalized)
  return normalized
}

export async function saveVerificationSettings(settings: VerificationSettings): Promise<void> {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const normalized = normalizeVerificationSettings(settings)
  const { error } = await supabase.rpc('admin_update_setting', {
    p_key: SETTING_KEY,
    p_value: normalized,
  })
  if (error) throw new Error(error.message)
  writeCachedVerificationSettings(normalized)
  window.dispatchEvent(new Event(VERIFICATION_SETTINGS_EVENT))
}
