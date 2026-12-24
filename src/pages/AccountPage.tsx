import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ArrowRight, Briefcase, CheckCircle2, Clock, Compass, Globe2, ShieldCheck } from 'lucide-react'
import cvAvatar from '../assets/cv-avatar.jpg'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'
import { fetchPublishedOpportunities } from '../services/opportunities/opportunityService'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
import {
  DASHBOARD_VISIBILITY_EVENT,
  DEFAULT_DASHBOARD_VISIBILITY,
  loadDashboardVisibility,
  resolveDashboardUserKey,
  type DashboardVisibilityConfig,
} from '../lib/settings/dashboardVisibility'
import {
  DEFAULT_VERIFICATION_SETTINGS,
  loadVerificationSettings,
  VERIFICATION_SETTINGS_EVENT,
  type VerificationSettings,
} from '../lib/settings/verificationSettings'
import {
  getUnifiedCvStorageKey,
  isUnifiedCvComplete,
} from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'
import type { Opportunity } from '../types/opportunity'

export function AccountRedirect() {
  const { role, loading } = useAuth()
  if (loading) return <p className="p-10" role="status">Loading your account…</p>
  return role ? <Navigate to={dashboardPath(role)} replace /> : <p className="p-10" role="alert">Account role unavailable. Please contact DHIU support.</p>
}

export function AccountPage({ title }: { title: string }) {
  const { profile, role, isZahrawiyya } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [verification, setVerification] = useState<string | null>(null)
  const [eligibleOpportunities, setEligibleOpportunities] = useState<Opportunity[]>([])
  const [visibility, setVisibility] = useState<DashboardVisibilityConfig>(
    DEFAULT_DASHBOARD_VISIBILITY,
  )
  const [verSettings, setVerSettings] = useState<VerificationSettings>(
    DEFAULT_VERIFICATION_SETTINGS,
  )
  const navigate = useNavigate()
  const cvComplete = (() => {
    if ((role !== 'hudawi' && role !== 'pg_student') || !profile?.id) return true
    try {
      const raw = localStorage.getItem(getUnifiedCvStorageKey(profile.id))
      return isUnifiedCvComplete(raw ? (JSON.parse(raw) as UnifiedCvProfile) : null)
    } catch {
      return false
    }
  })()
  const verificationPath =
    role === 'hudawi'
      ? '/hudawi/profile'
      : role === 'degree_student'
        ? '/student/profile'
        : role === 'pg_student'
          ? '/pg/profile'
          : null

  useEffect(() => {
    if (!supabase || !profile?.id || !verificationPath) return
    const client = supabase
    let active = true
    void client
      .from('verification_records')
      .select('status')
      .eq('user_id', profile.id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) setVerification(error ? 'Unavailable' : (data?.status ?? 'Not submitted'))
      })
    return () => {
      active = false
    }
  }, [profile?.id, verificationPath])

  useEffect(() => {
    let active = true
    function fetchVisibility() {
      void loadDashboardVisibility().then((cfg) => {
        if (active) setVisibility(cfg)
      })
    }
    function fetchVerSettings() {
      void loadVerificationSettings().then((cfg) => {
        if (active) setVerSettings(cfg)
      })
    }
    fetchVisibility()
    fetchVerSettings()
    window.addEventListener(DASHBOARD_VISIBILITY_EVENT, fetchVisibility)
    window.addEventListener(VERIFICATION_SETTINGS_EVENT, fetchVerSettings)
    return () => {
      active = false
      window.removeEventListener(DASHBOARD_VISIBILITY_EVENT, fetchVisibility)
      window.removeEventListener(VERIFICATION_SETTINGS_EVENT, fetchVerSettings)
    }
  }, [])

  const dashboardUserKey = resolveDashboardUserKey(role, isZahrawiyya)
  const userVis = dashboardUserKey ? visibility[dashboardUserKey] : null

  useEffect(() => {
    let active = true
    void fetchPublishedOpportunities({ limit: 12 }).then((opps) => {
      if (!active) return
      const filtered = opps
        .filter((opp) => {
          if (role === 'admin' || role === 'institution') return true
          if (userVis) {
            if (opp.opportunityType === 'job') return userVis.job
            if (opp.opportunityType === 'exchange') return userVis.exchange
            if (opp.opportunityType === 'dora') return userVis.training
          }
          return Boolean(role && opp.eligibleRoles.includes(role))
        })
        .slice(0, 3)
      setEligibleOpportunities(filtered)
    })
    return () => {
      active = false
    }
  }, [role, userVis])

  async function logout() {
    if (!supabase) return
    setBusy(true)
    const { error } = await supabase.auth.signOut()
    if (error) {
      setMessage(error.message)
      setBusy(false)
      return
    }
    navigate('/login', { replace: true })
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {(role === 'hudawi' || role === 'pg_student') && !cvComplete && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-edu-200 bg-gradient-to-r from-edu-50 via-white to-sky-50 p-5 shadow-xs">
          <div className="flex items-start gap-3.5">
            <img
              src={cvAvatar}
              alt="Unified CV"
              className="h-12 w-12 shrink-0 rounded-full object-cover shadow-sm"
            />
            <div>
              <p className="font-display text-sm font-bold text-slate-900 sm:text-base">
                Complete Your CV Profile &amp; DHIU Verification
              </p>
            </div>
          </div>
          <Link
            to={role === 'pg_student' ? '/pg/cv' : '/hudawi/cv'}
            className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-edu-700"
          >
            Open Profile Studio
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isZahrawiyya ? 'zahrawiyya' : role?.replaceAll('_', ' ')}
              </span>
              <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {isZahrawiyya && title === 'Hudawi dashboard' ? 'Zahrawiyya dashboard' : title}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Welcome back, <strong className="text-slate-900">{profile?.full_name}</strong>
              </p>
            </div>

            <button
              disabled={busy}
              onClick={logout}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {busy ? 'Signing out…' : 'Sign out'}
            </button>
          </div>

          {message && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {message}
            </p>
          )}
        </div>

        <div className="rounded-3xl border border-edu-100 bg-edu-600 p-6 text-white shadow-md shadow-edu-600/15 lg:col-span-4">
          {verificationPath ? (
            verSettings.userVerificationRequired ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-edu-100">
                    DHIU Verification
                  </span>
                  {verification === 'approved' ? (
                    <CheckCircle2 className="h-5 w-5 text-white" />
                  ) : (
                    <Clock className="h-5 w-5 text-edu-100" />
                  )}
                </div>
                <p className="mt-3 font-display text-2xl font-extrabold capitalize">
                  {verification ?? 'Loading…'}
                </p>
                <Link
                  to={verificationPath}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-edu-600 hover:bg-edu-50"
                >
                  {verification === 'rejected' ? 'Resubmit details' : 'Manage verification'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-edu-100">
                    Profile Details
                  </span>
                  <CheckCircle2 className="h-5 w-5 text-white" />
                </div>
                <p className="mt-3 font-display text-2xl font-extrabold">
                  Active Account
                </p>
                <Link
                  to={verificationPath}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-edu-600 hover:bg-edu-50"
                >
                  Fill / Edit Profile
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )
          ) : (
            <>
              <span className="text-xs font-semibold uppercase tracking-wider text-edu-100">
                Account Overview
              </span>
              <p className="mt-3 font-display text-xl font-extrabold">
                Active Account
              </p>
            </>
          )}
        </div>
      </div>

      {userVis && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(() => {
            const prefix =
              role === 'hudawi' ? '/hudawi' : role === 'degree_student' ? '/student' : '/pg'
            const cards = [
              userVis.job && {
                label: 'Find Jobs',
                desc: 'Browse open job vacancies',
                to: `${prefix}/jobs`,
                icon: Briefcase,
              },
              userVis.idsep && {
                label: 'IDSEP',
                desc: 'Apply for IDSEP programme',
                to: `${prefix}/idsp`,
                icon: Compass,
              },
              userVis.exchange && {
                label: 'Academic Exchange',
                desc: 'Explore exchange tracks',
                to: `${prefix}/exchange`,
                icon: Globe2,
              },
              userVis.training && {
                label: 'Training Programme',
                desc: 'View training programmes',
                to: `${prefix}/dora`,
                icon: Compass,
              },
            ].filter(Boolean) as { label: string; desc: string; to: string; icon: typeof Briefcase }[]

            return cards.map((card) => {
              const Icon = card.icon
              return (
                <Link
                  key={card.to}
                  to={card.to}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4 shadow-2xs transition-all hover:border-edu-200 hover:shadow-sm"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-slate-900">{card.label}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{card.desc}</p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-edu-50 text-edu-600">
                    <Icon className="h-4 w-4" />
                  </span>
                </Link>
              )
            })
          })()}
        </div>
      )}

      <div>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Eligible Published Opportunities
            </h2>
          </div>
          <Link to="/jobs" className="text-xs font-semibold text-edu-600 hover:underline">
            View all →
          </Link>
        </div>

        {eligibleOpportunities.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No published opportunities available for your category yet.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {eligibleOpportunities.map((opp) => (
              <Link
                key={opp.id}
                to={`/opportunities/${opp.slug}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-5 shadow-2xs transition-all hover:border-edu-200 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        {opp.institutionName}
                      </p>
                      <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                        {opp.title}
                      </h3>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-edu-50 text-edu-600">
                      <Briefcase className="h-5 w-5" />
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-edu-600">
                    {opp.compensationOrStipend}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                    {opp.summary}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px]">
                  <span className="rounded-full bg-edu-50 px-2.5 py-0.5 font-semibold text-edu-700">
                    {OPPORTUNITY_TYPE_LABELS[opp.opportunityType]}
                  </span>
                  <span className="text-slate-500">{opp.location}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
