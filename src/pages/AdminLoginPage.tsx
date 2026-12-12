import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'

export function AdminLoginPage() {
  const { session, role, refresh } = useAuth()
  const [message, setMessage] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  if (session && role === 'admin') {
    return <Navigate to="/secure-admin/dashboard" replace />
  }
  if (session && role) {
    return <Navigate to={dashboardPath(role)} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) {
      setMessage('Authentication is not configured yet.')
      return
    }
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    setBusy(true)
    setMessage('')
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      const { data: roleRow, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id)
        .single()
      if (roleError || roleRow?.role !== 'admin') {
        await supabase.auth.signOut()
        setMessage('Administrator access is required for this route.')
        return
      }
      await refresh()
      navigate('/secure-admin/dashboard', { replace: true })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sign in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-140px)] bg-slate-50/60 py-16 sm:py-24">
      <div className="mx-auto max-w-md px-4 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
          <div className="text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-edu-600 text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900">
              DHIU Administrator Sign In
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Restricted portal for authorised DHIU administrators only.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-slate-700">
              Administrator Email
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="admin@dhiu.in"
                className="mt-1.5 w-full rounded-full border border-slate-200 px-4 py-2.5 text-sm text-slate-900 focus:border-edu-600 focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Password
              <div className="relative mt-1.5">
                <input
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full rounded-full border border-slate-200 py-2.5 pl-4 pr-11 text-sm text-slate-900 focus:border-edu-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {message && (
              <p role="alert" className="rounded-2xl bg-red-50 p-3 text-xs font-medium text-red-800">
                {message}
              </p>
            )}

            <button
              disabled={busy || !supabase}
              className="w-full rounded-full bg-edu-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-edu-700 disabled:opacity-50"
            >
              {busy ? 'Verifying…' : 'Sign In as Administrator'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
