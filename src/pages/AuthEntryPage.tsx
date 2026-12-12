import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Briefcase, Building2, Eye, EyeOff, GraduationCap, Plane } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath, type RegistrationRole } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'

const roles: {
  id: RegistrationRole
  label: string
  bannerText: string
  icon: typeof Briefcase
}[] = [
  {
    id: 'hudawi',
    label: 'Hudawi',
    bannerText: 'As a Hudawi you get: Find and apply for jobs & DORA programmes.',
    icon: Briefcase,
  },
  {
    id: 'pg_student',
    label: 'PG student',
    bannerText: 'As a PG student you get: Apply for DORA, academic exchange & internships.',
    icon: GraduationCap,
  },
  {
    id: 'degree_student',
    label: 'IDSEP',
    bannerText: 'As an IDSEP (Degree) student you get: Apply for Intra Departmental Student Exchange Programs.',
    icon: Plane,
  },
  {
    id: 'institution',
    label: 'Institution',
    bannerText: 'As an Institution you get: Publish verified opportunities and manage applicants.',
    icon: Building2,
  },
]

export function AuthEntryPage({ mode }: { mode: 'login' | 'register' }) {
  const [selectedRole, setSelectedRole] = useState<RegistrationRole>('hudawi')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const { session, role, refresh } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  if (session && role) return <Navigate to={dashboardPath(role)} replace />

  const activeRole = roles.find((r) => r.id === selectedRole) ?? roles[0]

  async function submit(event: FormEvent<HTMLFormElement>) {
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
      if (mode === 'register') {
        const fullName = String(form.get('full_name') ?? '').trim()
        const phone = String(form.get('phone') ?? '').trim()
        if (!fullName || password.length < 8) {
          setMessage('Enter your name and a password of at least 8 characters.')
          return
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { full_name: fullName, phone, registration_role: selectedRole },
          },
        })
        if (error) throw error
        if (data.session) {
          await refresh()
          navigate('/account', { replace: true })
          return
        }
        setMessage(
          'Registration submitted. Please check your email for a confirmation link to activate your account.',
        )
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        await refresh()
        const from = (location.state as { from?: string } | null)?.from
        navigate(from?.startsWith('/') && !from.startsWith('//') ? from : '/account', {
          replace: true,
        })
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Authentication failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="min-h-[calc(100vh-140px)] bg-slate-50/60 py-14 sm:py-20"
      style={{
        backgroundImage:
          'radial-gradient(circle at 1px 1px, rgba(29, 78, 216, 0.06) 1px, transparent 0)',
        backgroundSize: '28px 28px',
      }}
    >
      <div className={`mx-auto px-4 sm:px-6 ${mode === 'register' ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="text-center">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {mode === 'register' ? 'Create your account' : 'Sign in to your account'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {mode === 'register'
              ? 'First, tell us who you are.'
              : 'Access your DHIU Career Connect account.'}
          </p>
        </div>

        {mode === 'register' && (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Account category">
            {roles.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                onClick={() => {
                  setSelectedRole(id)
                  setMessage('')
                }}
                aria-pressed={selectedRole === id}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-sm font-semibold transition-all ${
                  selectedRole === id
                    ? 'border-edu-600 bg-edu-600 text-white shadow-lg shadow-edu-600/20'
                    : 'border-slate-200/80 bg-white text-slate-800 shadow-2xs hover:border-edu-200 hover:bg-edu-50/40'
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 rounded-3xl border border-slate-100 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
          {mode === 'register' && (
            <div className="mb-5 rounded-2xl bg-sky-50 px-4 py-3 text-xs font-medium text-edu-700 sm:text-sm">
              {activeRole.bannerText}
            </div>
          )}

          <form className="space-y-4" onSubmit={submit}>
            {mode === 'register' ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    {selectedRole === 'institution' ? 'Institution name' : 'Full name'}
                    <input
                      name="full_name"
                      required
                      maxLength={160}
                      autoComplete={selectedRole === 'institution' ? 'organization' : 'name'}
                      placeholder={
                        selectedRole === 'institution'
                          ? 'e.g. Sabeelul Hidaya Islamic College'
                          : 'Your name'
                      }
                      className="mt-1.5 w-full rounded-full border border-slate-200 px-4 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Phone number (optional)
                    <input
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+91"
                      className="mt-1.5 w-full rounded-full border border-slate-200 px-4 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Email
                    <input
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="mt-1.5 w-full rounded-full border border-slate-200 px-4 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Password
                    <div className="relative mt-1.5">
                      <input
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        placeholder="Create a password (min 8 chars)"
                        className="w-full rounded-full border border-slate-200 py-2.5 pl-4 pr-11 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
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
                </div>
              </>
            ) : (
              <>
                <label className="block text-xs font-semibold text-slate-700">
                  Email
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-full border border-slate-200 px-4 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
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
                      autoCapitalize="none"
                      autoCorrect="off"
                      placeholder="••••••••"
                      className="w-full rounded-full border border-slate-200 py-2.5 pl-4 pr-11 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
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
              </>
            )}

            {message && (
              <p role="status" className="rounded-2xl bg-sky-50 p-3 text-xs font-medium text-edu-800 sm:text-sm">
                {message}
              </p>
            )}

            <button
              disabled={busy || !supabase}
              className="w-full rounded-full bg-edu-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm shadow-edu-600/20 transition-all hover:bg-edu-700 disabled:opacity-50"
            >
              {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
            </button>
          </form>

          {!supabase && (
            <p className="mt-3 text-sm text-amber-800">
              Add the Supabase project URL and publishable key to enable authentication.
            </p>
          )}

          {mode === 'login' && (
            <p className="mt-4 text-center text-sm">
              <Link to="/forgot-password" className="text-edu-600 hover:underline">
                Forgot password?
              </Link>
            </p>
          )}

          <p className="mt-5 text-center text-sm text-slate-600">
            {mode === 'login' ? 'New here? ' : 'Already registered? '}
            <Link
              className="font-semibold text-edu-600 hover:underline"
              to={mode === 'login' ? '/register' : '/login'}
            >
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
