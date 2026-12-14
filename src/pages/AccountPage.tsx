import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ArrowRight, Briefcase, CheckCircle2, Clock, ShieldCheck } from 'lucide-react'
import cvAvatar from '../assets/cv-avatar.jpg'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'
import { fetchPublishedOpportunities } from '../services/opportunities/opportunityService'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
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
  const { profile, role } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [verification, setVerification] = useState<string | null>(null)
  const [eligibleOpportunities, setEligibleOpportunities] = useState<Opportunity[]>([])
  const navigate = useNavigate()
  const cvComplete = (() => {
    if (role !== 'hudawi' || !profile?.id) return true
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
    void fetchPublishedOpportunities({ limit: 12 }).then((opps) => {
      if (!active) return
      const filtered = opps
        .filter(
          (opp) =>
            role === 'admin' ||
            role === 'institution' ||
            (role && opp.eligibleRoles.includes(role)),
        )
        .slice(0, 3)
      setEligibleOpportunities(filtered)
    })
    return () => {
      active = false
    }
  }, [role])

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
      {role === 'hudawi' && !cvComplete && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-edu-200 bg-gradient-to-r from-edu-50 via-white to-sky-50 p-5 shadow-xs">
          <div className="flex items-start gap-3.5">
            <img
              src={cvAvatar}
              alt="Hudawi CV"
              className="h-12 w-12 shrink-0 rounded-full object-cover shadow-sm"
            />
            <div>
              <p className="font-display text-sm font-bold text-slate-900 sm:text-base">
                Complete Your CV Profile &amp; DHIU Verification
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Fill out the Profile Studio form, submit your DHIU admission details for verification, and generate your standardised A4 CV.
              </p>
            </div>
          </div>
          <Link
            to="/hudawi/cv"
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
                {role?.replaceAll('_', ' ')}
              </span>
              <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {title}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Welcome back, <strong className="text-slate-900">{profile?.full_name}</strong> · {profile?.email}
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

      <div>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Eligible Published Opportunities
            </h2>
            <p className="text-xs text-slate-500">
              Live opportunities matched to your account category.
            </p>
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
