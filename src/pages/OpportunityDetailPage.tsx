import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  Lock,
  MapPin,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import { fetchPublishedOpportunityBySlug } from '../services/opportunities/opportunityService'
import {
  listMyDocuments,
  type UserDocument,
} from '../services/documents/documentService'
import {
  OPPORTUNITY_TYPE_LABELS,
  ROLE_LABELS,
} from '../lib/permissions/eligibility'
import { loadVerificationSettings } from '../lib/settings/verificationSettings'
import {
  DASHBOARD_VISIBILITY_EVENT,
  DEFAULT_DASHBOARD_VISIBILITY,
  isOpportunityEnabledByVisibility,
  loadDashboardVisibility,
  type DashboardVisibilityConfig,
} from '../lib/settings/dashboardVisibility'
import {
  getUnifiedCvStorageKey,
  isUnifiedCvComplete,
} from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'
import type { ApplicantRole, Opportunity } from '../types/opportunity'

function applicationsPathForRole(role: string | null): string {
  if (role === 'hudawi') return '/hudawi/applications'
  if (role === 'degree_student') return '/student/applications'
  if (role === 'pg_student') return '/pg/applications'
  return '/account'
}

function verificationPathForRole(role: string | null): string {
  if (role === 'hudawi') return '/hudawi/profile'
  if (role === 'degree_student') return '/student/profile'
  if (role === 'pg_student') return '/pg/profile'
  return '/account'
}

function documentsPathForRole(role: string | null): string {
  if (role === 'hudawi') return '/hudawi/cv'
  if (role === 'degree_student') return '/student/documents'
  if (role === 'pg_student') return '/pg/documents'
  return '/account'
}

export function OpportunityDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const { session, role, isZahrawiyya } = useAuth()
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null)
  const [visibility, setVisibility] = useState<DashboardVisibilityConfig>(
    DEFAULT_DASHBOARD_VISIBILITY,
  )
  const [loading, setLoading] = useState(true)
  const [verified, setVerified] = useState<boolean | null>(null)
  const [existingStatus, setExistingStatus] = useState<string | null>(null)
  const [coverLetter, setCoverLetter] = useState('')
  const [savedDocs, setSavedDocs] = useState<UserDocument[]>([])
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    function fetchVisibility() {
      void loadDashboardVisibility().then((cfg) => {
        if (active) setVisibility(cfg)
      })
    }
    fetchVisibility()
    window.addEventListener(DASHBOARD_VISIBILITY_EVENT, fetchVisibility)
    return () => {
      active = false
      window.removeEventListener(DASHBOARD_VISIBILITY_EVENT, fetchVisibility)
    }
  }, [])

  useEffect(() => {
    if (!slug) return
    let active = true
    void fetchPublishedOpportunityBySlug(slug).then((data) => {
      if (active) {
        setOpportunity(data)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [slug])

  const userId = session?.user.id
  const oppId = opportunity?.id

  useEffect(() => {
    if (!supabase || !userId || !oppId) return
    const client = supabase
    let active = true

    async function loadApplicantState() {
      const isApplicant =
        role === 'hudawi' || role === 'degree_student' || role === 'pg_student'
      if (!isApplicant) {
        if (active) {
          setVerified(false)
          setExistingStatus(null)
        }
        return
      }

      const [verRes, appRes, docsList, verSettings] = await Promise.all([
        client
          .from(role === 'hudawi' ? 'hudawi_profiles' : 'student_profiles')
          .select('verification_status')
          .eq('user_id', userId)
          .maybeSingle(),
        client
          .from('applications')
          .select('status')
          .eq('opportunity_id', oppId)
          .eq('applicant_id', userId)
          .maybeSingle(),
        listMyDocuments(),
        loadVerificationSettings(),
      ])

      if (!active) return
      setVerified(!verSettings.userVerificationRequired || verRes.data?.verification_status === 'approved')
      setExistingStatus(appRes.data?.status ?? null)
      setSavedDocs(docsList)
      const defaultCv = docsList.find((d) => d.document_type === 'cv') ?? docsList[0]
      if (defaultCv) setSelectedDocIds([defaultCv.id])
    }

    void loadApplicantState()
    return () => {
      active = false
    }
  }, [userId, oppId, role])

  const isHudawiJob =
    (role === 'hudawi' || role === 'pg_student') &&
    opportunity?.opportunityType === 'job'
  const cvProfilePath = role === 'pg_student' ? '/pg/cv' : '/hudawi/cv'
  const hudawiCvComplete = (() => {
    if (!isHudawiJob || !userId) return true
    try {
      const raw = localStorage.getItem(getUnifiedCvStorageKey(userId))
      return isUnifiedCvComplete(raw ? (JSON.parse(raw) as UnifiedCvProfile) : null)
    } catch {
      return false
    }
  })()

  async function handleApply(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !opportunity) return
    if (isHudawiJob && !hudawiCvComplete) {
      setError('Please complete your CV Profile in Profile Studio before applying for a job.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')

    const { error: rpcError } = await supabase.rpc('submit_application', {
      p_opportunity_id: opportunity.id,
      p_cover_letter: coverLetter.trim() || null,
      p_document_ids: selectedDocIds,
    })

    if (rpcError) {
      setError(rpcError.message)
    } else {
      setExistingStatus('submitted')
      setNotice('Your application has been submitted successfully.')
      void supabase.functions.invoke('send-notifications').catch(() => {})
    }
    setBusy(false)
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-slate-500">
        Loading opportunity details…
      </div>
    )
  }

  if (!opportunity) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-edu-900">
          Opportunity Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This listing may have been closed or is no longer published.
        </p>
        <Link
          to="/jobs"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-edu-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-edu-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Opportunities
        </Link>
      </div>
    )
  }

  const isApplicantRole =
    role === 'hudawi' || role === 'degree_student' || role === 'pg_student'
  const isRoleEligible =
    isApplicantRole &&
    (opportunity.eligibleRoles.includes(role as ApplicantRole) ||
      isOpportunityEnabledByVisibility(
        visibility,
        role,
        isZahrawiyya,
        opportunity.opportunityType,
      ))

  return (
    <div className="bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-edu-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
                  {OPPORTUNITY_TYPE_LABELS[opportunity.opportunityType]}
                </span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Published
                </span>
              </div>

              <h1 className="mt-4 font-display text-2xl font-extrabold text-edu-900 sm:text-3xl">
                {opportunity.title}
              </h1>

              <p className="mt-2 text-sm font-semibold text-edu-600">
                {opportunity.institutionName}
              </p>

              <div className="mt-5 flex flex-wrap gap-4 border-y border-slate-100 py-4 text-xs text-slate-600 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-edu-600" />
                  {opportunity.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-edu-600" />
                  {opportunity.workMode}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-edu-600" />
                  Deadline: {opportunity.deadline}
                </span>
              </div>

              <div className="mt-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-edu-900">
                  Overview
                </h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 sm:text-base">
                  {opportunity.description}
                </p>
              </div>

              {opportunity.requirements.length > 0 && (
                <div className="mt-8">
                  <h2 className="font-display text-lg font-bold text-edu-900">
                    Key Requirements
                  </h2>
                  <ul className="mt-3 space-y-2.5">
                    {opportunity.requirements.map((req) => (
                      <li
                        key={req}
                        className="flex items-start gap-2.5 text-sm text-slate-600"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-edu-600" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <aside className="space-y-5 lg:col-span-4">
            <div className="rounded-3xl border border-edu-100 bg-edu-50/70 p-6">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-edu-700">
                <ShieldCheck className="h-4 w-4" />
                Eligibility &amp; Application
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {opportunity.eligibleRoles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-edu-800 shadow-2xs"
                  >
                    {ROLE_LABELS[r]}
                  </span>
                ))}
              </div>

              <div className="mt-5 rounded-2xl border border-edu-200/70 bg-white p-4">
                {!session ? (
                  <>
                    <div className="flex items-center gap-2 text-xs font-semibold text-edu-900">
                      <Lock className="h-4 w-4 text-edu-600" />
                      Sign In Required
                    </div>
                    <div className="mt-4 flex flex-col gap-2">
                      <Link
                        to="/login"
                        className="rounded-full bg-edu-600 px-4 py-2 text-center text-xs font-semibold text-white hover:bg-edu-700"
                      >
                        Sign In to Apply
                      </Link>
                      <Link
                        to="/register"
                        className="rounded-full border border-slate-200 px-4 py-2 text-center text-xs font-semibold text-edu-900 hover:bg-slate-50"
                      >
                        Create Account
                      </Link>
                    </div>
                  </>
                ) : !isApplicantRole ? (
                  <p className="text-xs text-slate-600">
                    Signed in as <strong>{role}</strong>. Applications are only open to eligible Hudawi, Degree, and PG student accounts.
                  </p>
                ) : !isRoleEligible ? (
                  <p className="text-xs text-amber-800">
                    Your account category (<strong>{ROLE_LABELS[role as ApplicantRole]}</strong>) is not eligible for this opportunity type.
                  </p>
                ) : verified === false ? (
                  <>
                    <p className="text-xs font-semibold text-amber-900">
                      DHIU Verification Required
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Your DHIU verification must be approved before applying.
                    </p>
                    <Link
                      to={verificationPathForRole(role)}
                      className="mt-3 inline-block rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700"
                    >
                      Complete Verification
                    </Link>
                  </>
                ) : existingStatus ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Application Submitted ({existingStatus.replace('_', ' ')})
                    </div>
                    {notice && <p className="text-xs text-edu-700">{notice}</p>}
                    <Link
                      to={applicationsPathForRole(role)}
                      className="inline-block w-full rounded-full bg-edu-600 px-4 py-2 text-center text-xs font-semibold text-white hover:bg-edu-700"
                    >
                      Track My Applications
                    </Link>
                  </div>
                ) : isHudawiJob && !hudawiCvComplete ? (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-amber-900">
                      CV Profile Required
                    </p>
                    <p className="text-xs text-slate-600">
                      Applicants must complete their CV Profile in Profile Studio before applying for a job.
                    </p>
                    <Link
                      to={cvProfilePath}
                      className="inline-block w-full rounded-full bg-edu-600 px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-edu-700"
                    >
                      Complete CV Profile
                    </Link>
                  </div>
                ) : (
                  <form onSubmit={handleApply} className="space-y-3">
                    {isHudawiJob && (
                      <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                        <span className="font-semibold text-emerald-800">
                          CV Profile Ready
                        </span>
                        <Link
                          to={cvProfilePath}
                          className="font-semibold text-edu-600 hover:underline"
                        >
                          Edit CV Profile
                        </Link>
                      </div>
                    )}
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          Attach Saved CV / Documents
                        </span>
                        <Link
                          to={documentsPathForRole(role)}
                          className="text-[11px] font-semibold text-edu-600 hover:underline"
                        >
                          Upload / Manage
                        </Link>
                      </div>
                      {savedDocs.length === 0 ? (
                        <p className="mt-1 text-[11px] text-slate-500">
                          No saved documents yet. You can upload one in your dashboard.
                        </p>
                      ) : (
                        <div className="mt-1.5 space-y-1.5">
                          {savedDocs.map((doc) => {
                            const checked = selectedDocIds.includes(doc.id)
                            return (
                              <label
                                key={doc.id}
                                className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedDocIds((prev) =>
                                      checked
                                        ? prev.filter((id) => id !== doc.id)
                                        : [...prev, doc.id],
                                    )
                                  }
                                />
                                <span className="truncate font-medium">
                                  {doc.original_filename}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <label className="block text-xs font-semibold text-slate-700">
                      Cover Letter / Note (optional)
                      <textarea
                        rows={4}
                        maxLength={5000}
                        value={coverLetter}
                        onChange={(e) => setCoverLetter(e.target.value)}
                        placeholder="Introduce your academic background and interest..."
                        className="mt-1.5 w-full rounded-xl border border-slate-200 p-2.5 text-xs font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                    {error && (
                      <p role="alert" className="text-xs font-medium text-red-700">
                        {error}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={busy || verified === null}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-edu-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {busy ? 'Submitting…' : 'Submit Application'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
