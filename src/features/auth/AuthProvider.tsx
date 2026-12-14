import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase/client'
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AccountProfile | null>(null)
  const [role, setRole] = useState<AccountRole | null>(null)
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
        if (alive) { setSession(null); setProfile(null); setRole(null); setLoading(false) }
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
      if (!alive || current !== request) return
      loadingUserId = null
      loadedUserId = profileResult.error || roleResult.error ? null : next.user.id
      setProfile(profileResult.data as AccountProfile | null)
      setRole((roleResult.data?.role as AccountRole) ?? null)
      setError(accountError(profileResult.error?.message ?? roleResult.error?.message ?? null))
      setLoading(false)
    }

    // The callback does no async Supabase calls, avoiding auth lock contention.
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      const force = event === 'USER_UPDATED'
      window.setTimeout(() => { if (alive) void load(next, force) }, 0)
    })
    void client.auth.getSession().then(({ data }) => { if (alive) void load(data.session) })
    return () => { alive = false; request++; subscription.unsubscribe() }
  }, [])

  async function refresh() {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    const next = data.session
    setSession(next)
    if (!next) { setProfile(null); setRole(null); return }
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('id,full_name,email,phone,account_status').eq('id', next.user.id).single(),
      supabase.from('user_roles').select('role').eq('user_id', next.user.id).single(),
    ])
    setProfile(p.data as AccountProfile | null)
    setRole((r.data?.role as AccountRole) ?? null)
    setError(accountError(p.error?.message ?? r.error?.message ?? null))
  }

  return <AuthContext.Provider value={{ session, profile, role, loading, error, refresh }}>{children}</AuthContext.Provider>
}
