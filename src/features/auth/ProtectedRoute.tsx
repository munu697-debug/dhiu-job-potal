import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { dashboardPath, verificationPath, type AccountRole } from './types'

export function ProtectedRoute({
  allowed,
  requireVerified = false,
}: {
  allowed: AccountRole[]
  requireVerified?: boolean
}) {
  const { session, profile, role, verified, loading, error } = useAuth()
  const location = useLocation()
  if (loading) return <div className="mx-auto max-w-4xl p-10" role="status">Loading your account…</div>
  if (!supabaseReady()) return <div className="mx-auto max-w-4xl p-10">Authentication is not configured yet.</div>
  if (!session || session.user.is_anonymous) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (error || !profile || !role) return <div className="mx-auto max-w-4xl p-10" role="alert">Unable to load account permissions. {error}</div>
  if (profile.account_status !== 'active') return <div className="mx-auto max-w-4xl p-10">Your account is suspended. Contact DHIU support.</div>
  if (!allowed.includes(role)) return <Navigate to={dashboardPath(role)} replace />
  if (requireVerified && !verified) return <Navigate to={verificationPath(role)} replace />
  return <Outlet />
}

function supabaseReady() { return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) }
