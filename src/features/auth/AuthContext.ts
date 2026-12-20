import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { AccountProfile, AccountRole } from './types'

export interface AuthState {
  session: Session | null
  profile: AccountProfile | null
  role: AccountRole | null
  isZahrawiyya: boolean
  verified: boolean
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider is required')
  return value
}
