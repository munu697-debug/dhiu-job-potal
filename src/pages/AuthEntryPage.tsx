import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Award, Briefcase, Building2, Eye, EyeOff, GraduationCap, Plane } from 'lucide-react'
import { ModernSelect } from '../components/common/ModernSelect'
import {
  DEFAULT_EXCHANGE_CONFIG,
  DEFAULT_IDSP_CONFIG,
  IDSP_INSTITUTIONS,
  loadProgrammeConfig,
} from '../data/programmeFormsData'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath, type RegistrationRole } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'

type RegistrationCardId = 'hudawi' | 'pg_student' | 'degree_student' | 'zaharawiya'
type RegistrationSelection = RegistrationCardId | 'institution'

const roles: {
  id: RegistrationCardId
  registrationRole: RegistrationRole
  label: string
  bannerText: string
  icon: typeof Briefcase
}[] = [
  {
    id: 'hudawi',
    registrationRole: 'hudawi',
    label: 'Hudawi',
    bannerText: 'As a Hudawi you get: Find and apply for jobs & DORA programmes.',
    icon: Briefcase,
  },
  {
    id: 'pg_student',
    registrationRole: 'pg_student',
    label: 'PG student',
    bannerText: 'As a PG student you get: Apply for DORA, academic exchange & internships.',
    icon: GraduationCap,
  },
  {
    id: 'degree_student',
    registrationRole: 'degree_student',
    label: 'UG',
    bannerText: 'As an IDSEP (Degree) student you get: Apply for Intra Departmental Student Exchange Programs.',
    icon: Plane,
  },
  {
    id: 'zaharawiya',
    registrationRole: 'hudawi',
    label: 'Zahrawiyya',
    bannerText: 'As a Zahrawiyya you get: Find and apply for jobs & DORA programmes.',
    icon: Award,
  },
]

export function AuthEntryPage({ mode }: { mode: 'login' | 'register' }) {
  const [selectedCard, setSelectedCard] = useState<RegistrationSelection>('hudawi')
  const selectedRole: RegistrationRole =
    selectedCard === 'institution'
      ? 'institution'
      : (roles.find((r) => r.id === selectedCard)?.registrationRole ?? 'hudawi')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [institutes, setInstitutes] = useState<string[]>(IDSP_INSTITUTIONS)
  const [selectedInstitutionOption, setSelectedInstitutionOption] = useState('')
  const [customInstitutionName, setCustomInstitutionName] = useState('')
  const { session, role, refresh } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (mode !== 'register') return
    let active = true
    void Promise.all([
      loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG),
      loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG),
    ]).then(([idspRec, exRec]) => {
      if (!active) return
      const merged = Array.from(
        new Set([
          ...(idspRec.config.institutions ?? IDSP_INSTITUTIONS),
          ...(exRec.config.institutions ?? []),
        ]),
      )
      if (merged.length > 0) setInstitutes(merged)
    })
    return () => {
      active = false
    }
  }, [mode])

  const institutionOptions = useMemo(
    () => [
      ...institutes.map((name) => ({ value: name, label: name })),
      { value: '__other__', label: 'Other (Enter custom institution)' },
    ],
    [institutes],
  )

  const from = (location.state as { from?: string } | null)?.from
  const returnTo = from?.startsWith('/') && !from.startsWith('//') ? from : null
  if (session && !session.user.is_anonymous && role) return <Navigate to={returnTo ?? dashboardPath(role)} replace />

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
        const fullName =
          selectedRole === 'institution'
            ? (selectedInstitutionOption === '__other__'
                ? customInstitutionName
                : selectedInstitutionOption
              ).trim()
            : String(form.get('full_name') ?? '').trim()
        const phone = String(form.get('phone') ?? '').trim()
        if (!fullName || !phone || password.length < 8) {
          setMessage(
            selectedRole === 'institution' && !fullName
              ? 'Select an institution from the list or choose Other to type your institution name.'
              : 'Enter your name, WhatsApp number, and a password of at least 8 characters.',
          )
          return
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: fullName,
              phone,
              registration_role: selectedRole,
              ...(selectedCard === 'zaharawiya' ? { programme: 'Zahrawiyya' } : {}),
            },
          },
        })
        if (error) throw error
        if (data.session) {
          await refresh()
          navigate(returnTo ?? '/account', { replace: true })
          return
        }
        setMessage(
          'Registration submitted. Please check your email for a confirmation link to activate your account.',
        )
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        await refresh()
        navigate(returnTo ?? '/account', {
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
                  setSelectedCard(id)
                  setMessage('')
                }}
                aria-pressed={selectedCard === id}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-sm font-semibold transition-all ${
                  selectedCard === id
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
          {mode === 'register' && selectedCard === 'institution' && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-edu-100 bg-edu-50/60 px-4 py-2.5 text-xs text-slate-700">
              <span className="flex items-center gap-2 font-semibold text-edu-700">
                <Building2 className="h-4 w-4" />
                Registering as an Institution
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedCard('hudawi')
                  setMessage('')
                }}
                className="font-semibold text-edu-600 hover:underline"
              >
                Switch back
              </button>
            </div>
          )}
          <form className="space-y-4" onSubmit={submit}>
            {mode === 'register' ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {selectedRole === 'institution' ? (
                    <div className="block text-xs font-semibold text-slate-700">
                      <span>Institution name</span>
                      <div className="mt-1.5">
                        <ModernSelect
                          aria-label="Institution name"
                          value={selectedInstitutionOption}
                          onChange={(val) => {
                            setSelectedInstitutionOption(val)
                            if (val !== '__other__') setCustomInstitutionName('')
                          }}
                          options={institutionOptions}
                          searchable
                          searchPlaceholder="Search institution..."
                          placeholder="Select your institution"
                          buttonClassName="rounded-full px-4 py-2.5 text-sm font-normal"
                        />
                      </div>
                      {selectedInstitutionOption === '__other__' && (
                        <input
                          name="custom_institution_name"
                          required
                          maxLength={160}
                          autoComplete="organization"
                          value={customInstitutionName}
                          onChange={(e) => setCustomInstitutionName(e.target.value)}
                          placeholder="Type your institution name..."
                          className="mt-2 w-full rounded-full border border-edu-200 bg-edu-50/30 px-4 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:bg-white focus:outline-none"
                        />
                      )}
                    </div>
                  ) : (
                    <label className="block text-xs font-semibold text-slate-700">
                      Full name
                      <input
                        name="full_name"
                        required
                        maxLength={160}
                        autoComplete="name"
                        placeholder="Your name"
                        className="mt-1.5 w-full rounded-full border border-slate-200 px-4 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                  )}
                  <label className="block text-xs font-semibold text-slate-700">
                    WhatsApp number *
                    <input
                      name="phone"
                      type="tel"
                      required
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
              state={returnTo ? { from: returnTo } : undefined}
            >
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </Link>
          </p>

          {mode === 'register' && selectedCard !== 'institution' && (
            <p className="mt-2.5 text-center text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setSelectedCard('institution')
                  setMessage('')
                }}
                className="font-medium text-edu-600 hover:underline"
              >
                Register as an institution
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
