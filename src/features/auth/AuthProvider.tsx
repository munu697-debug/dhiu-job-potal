import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase/client'
import {
  loadVerificationSettings,
  VERIFICATION_SETTINGS_EVENT,
} from '../../lib/settings/verificationSettings'
import type { AccountProfile, AccountRole } from './types'
import { AuthContext } from './AuthContext'

function accountError(message: string | null) {
  if (message?.includes("Could not find the table 'public.profiles'")) {
    return 'The profiles table is missing from this Supabase project. Apply the Phase 2 database migration to the project configured in .env.'
  }
  if (message?.includes("Could not find the table 'public.user_roles'")) {
    return 'The user_roles table is missing from this Supabase project. Apply the Phase 2 database migration to the project configured in .env.'
  }
  return message
}

async function fetchVerificationStatus(userId: string, role: AccountRole | null): Promise<boolean> {
  if (!supabase || !role) return false
  if (role === 'admin') return true
  const verSettings = await loadVerificationSettings()
  if (
    (role === 'hudawi' || role === 'degree_student' || role === 'pg_student') &&
    !verSettings.userVerificationRequired
  ) {
    return true
  }
  if (role === 'institution' && !verSettings.institutionVerificationRequired) {
    return true
  }
  if (role === 'hudawi') {
    const { data } = await supabase
      .from('hudawi_profiles')
      .select('verification_status')
      .eq('user_id', userId)
      .maybeSingle()
    return data?.verification_status === 'approved'
  }
  if (role === 'degree_student' || role === 'pg_student') {
    const { data } = await supabase
      .from('student_profiles')
      .select('verification_status')
      .eq('user_id', userId)
      .maybeSingle()
    return data?.verification_status === 'approved'
  }
  if (role === 'institution') {
    const { data } = await supabase
      .from('institution_members')
      .select('institutions(verification_status)')
      .eq('user_id', userId)
      .maybeSingle()
    const instRel = (data as { institutions?: { verification_status?: string } | { verification_status?: string }[] | null } | null)?.institutions
    const status = Array.isArray(instRel) ? instRel[0]?.verification_status : instRel?.verification_status
    return status === 'approved'
  }
  return false
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AccountProfile | null>(null)
  const [role, setRole] = useState<AccountRole | null>(null)
  const [verified, setVerified] = useState(false)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true
    let request = 0
    let loadedUserId: string | null = null
    let loadingUserId: string | null = null

    async function load(next: Session | null, force = false) {
      if (!next) {
        request++
        loadedUserId = null
        loadingUserId = null
        if (alive) { setSession(null); setProfile(null); setRole(null); setVerified(false); setLoading(false) }
        return
      }
      if (!force && (loadedUserId === next.user.id || loadingUserId === next.user.id)) {
        if (alive) setSession(next)
        return
      }
      const current = ++request
      loadingUserId = next.user.id
      if (alive) { setLoading(true); setSession(next) }
      const [profileResult, roleResult] = await Promise.all([
        client.from('profiles').select('id,full_name,email,phone,account_status').eq('id', next.user.id).single(),
        client.from('user_roles').select('role').eq('user_id', next.user.id).single(),
      ])
      const nextRole = (roleResult.data?.role as AccountRole) ?? null
      const isVerified = await fetchVerificationStatus(next.user.id, nextRole)
      if (!alive || current !== request) return
      loadingUserId = null
      loadedUserId = profileResult.error || roleResult.error ? null : next.user.id
      setProfile(profileResult.data as AccountProfile | null)
      setRole(nextRole)
      setVerified(isVerified)
      setError(accountError(profileResult.error?.message ?? roleResult.error?.message ?? null))
      setLoading(false)
    }

    // The callback does no async Supabase calls, avoiding auth lock contention.
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      const force = event === 'USER_UPDATED'
      window.setTimeout(() => { if (alive) void load(next, force) }, 0)
    })
    void client.auth.getSession().then(({ data }) => { if (alive) void load(data.session) })
    const handleSettingsChange = () => {
      if (alive && loadedUserId) {
        void client.auth.getSession().then(({ data }) => {
          if (alive && data.session) void load(data.session, true)
        })
      }
    }
    window.addEventListener(VERIFICATION_SETTINGS_EVENT, handleSettingsChange)
    return () => {
      alive = false
      request++
      subscription.unsubscribe()
      window.removeEventListener(VERIFICATION_SETTINGS_EVENT, handleSettingsChange)
    }
  }, [])

  async function refresh() {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    const next = data.session
    setSession(next)
    if (!next) { setProfile(null); setRole(null); setVerified(false); return }
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('id,full_name,email,phone,account_status').eq('id', next.user.id).single(),
      supabase.from('user_roles').select('role').eq('user_id', next.user.id).single(),
    ])
    const nextRole = (r.data?.role as AccountRole) ?? null
    const isVerified = await fetchVerificationStatus(next.user.id, nextRole)
    setProfile(p.data as AccountProfile | null)
    setRole(nextRole)
    setVerified(isVerified)
    setError(accountError(p.error?.message ?? r.error?.message ?? null))
  }

  const nextRole = role
  const isZahrawiyya =
    nextRole === 'hudawi' && session?.user.user_metadata?.programme === 'Zahrawiyya'

  return <AuthContext.Provider value={{ session, profile, role: nextRole, isZahrawiyya, verified, loading, error, refresh }}>{children}</AuthContext.Provider>
}
