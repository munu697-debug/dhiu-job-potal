import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react'
import {
  DEFAULT_IDSP_CONFIG,
  IDSP_DEPARTMENTS,
  IDSP_INSTITUTIONS,
  loadProgrammeConfig,
} from '../data/programmeFormsData'
import { PG_DEPARTMENTS } from '../data/unifiedCvOptions'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath, type AccountRole } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'
import { getUnifiedCvStorageKey } from '../lib/utils/unifiedCvPdf'
import { HudawiProfileStudioPage } from './HudawiProfileStudioPage'

type VerificationRecord = {
  id: string
  status: 'pending' | 'approved' | 'rejected'
  submitted_at: string
  reviewed_at: string | null
  review_notes: string | null
  submitted_details: { dhiu_id: string; programme: string }
}

const labels: Record<string, string> = {
  hudawi: 'Hudawi', degree_student: 'UG Student', pg_student: 'PG Student',
}

const STATUS_STYLES = {
  approved: {
    box: 'border-emerald-200 bg-emerald-50/70',
    badge: 'bg-emerald-100 text-emerald-800',
    title: 'text-emerald-950',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  pending: {
    box: 'border-amber-200 bg-amber-50/70',
    badge: 'bg-amber-100 text-amber-800',
    title: 'text-amber-950',
    icon: Clock,
    iconColor: 'text-amber-600',
  },
  rejected: {
    box: 'border-red-200 bg-red-50/70',
    badge: 'bg-red-100 text-red-800',
    title: 'text-red-950',
    icon: XCircle,
    iconColor: 'text-red-600',
  },
} as const

export function VerificationProfilePage() {
  const { session, role, isZahrawiyya } = useAuth()
  const isHudawi = role === 'hudawi'
  const isPg = role === 'pg_student'
  const userId = session?.user.id
  const [history, setHistory] = useState<VerificationRecord[]>([])
  const [details, setDetails] = useState<Record<string, string | number | null> | null>(null)
  const [institutions, setInstitutions] = useState<string[]>(IDSP_INSTITUTIONS)
  const [departments, setDepartments] = useState<string[]>(isPg ? PG_DEPARTMENTS : IDSP_DEPARTMENTS)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase || !userId || !role) return
    const client = supabase
    let active = true
    async function load() {
      setLoading(true)
      const [records, profile, idspCfg] = await Promise.all([
        client.from('verification_records').select('id,status,submitted_at,reviewed_at,review_notes,submitted_details').eq('user_id', userId).order('submitted_at', { ascending: false }),
        client.from(isHudawi ? 'hudawi_profiles' : 'student_profiles').select('*').eq('user_id', userId).maybeSingle(),
        loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG),
      ])
      if (!active) return
      setError(records.error?.message ?? profile.error?.message ?? '')
      setHistory((records.data ?? []) as VerificationRecord[])
      setDetails(profile.data as Record<string, string | number | null> | null)
      if (idspCfg.config.institutions?.length) setInstitutions(idspCfg.config.institutions)
      setDepartments(
        isPg
          ? PG_DEPARTMENTS
          : idspCfg.config.departments?.length
            ? idspCfg.config.departments
            : IDSP_DEPARTMENTS,
      )
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, role, isHudawi, isPg])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId) return
    const form = new FormData(event.currentTarget)
    setBusy(true); setError('')
    const { error: submitError } = await supabase.rpc('submit_dhiu_verification', {
      p_dhiu_id: String(form.get('dhiu_id') ?? '').trim(),
      p_programme: String(form.get('programme') ?? '').trim(),
      p_graduation_year: isHudawi ? Number(form.get('graduation_year')) : null,
      p_department: isHudawi ? null : String(form.get('department') ?? '').trim(),
      p_academic_year: isHudawi ? null : String(form.get('academic_year') ?? '').trim(),
    })
    if (submitError) setError(submitError.message)
    else {
      if (isHudawi) {
        try {
          const rawCv = localStorage.getItem(getUnifiedCvStorageKey(userId))
          if (rawCv) {
            await supabase.rpc('save_hudawi_unified_cv', {
              p_unified_cv: JSON.parse(rawCv),
            })
          }
        } catch {
          // ignore localStorage/JSON errors
        }
      }
      const [records, profile] = await Promise.all([
        supabase.from('verification_records').select('id,status,submitted_at,reviewed_at,review_notes,submitted_details').eq('user_id', userId).order('submitted_at', { ascending: false }),
        supabase.from(isHudawi ? 'hudawi_profiles' : 'student_profiles').select('*').eq('user_id', userId).maybeSingle(),
      ])
      if (records.error || profile.error) setError(records.error?.message ?? profile.error?.message ?? '')
      else { setHistory(records.data as VerificationRecord[]); setDetails(profile.data as Record<string, string | number | null> | null) }
    }
    setBusy(false)
  }

  const latest = history[0]
  const maySubmit = !latest || latest.status === 'rejected'
  const savedCollege = String(details?.programme ?? '')
  const collegeOptions =
    savedCollege && !institutions.includes(savedCollege)
      ? [savedCollege, ...institutions]
      : institutions
  const savedDepartment = String(details?.department ?? '')
  const departmentOptions =
    savedDepartment && !departments.includes(savedDepartment)
      ? [savedDepartment, ...departments]
      : departments

  const roleLabel = isZahrawiyya ? 'Zahrawiyya' : (labels[role ?? ''] ?? 'DHIU')
  const latestStyle = latest ? STATUS_STYLES[latest.status] : null
  const LatestIcon = latestStyle?.icon ?? Clock

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={dashboardPath(role as AccountRole)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-edu-600 hover:underline sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {roleLabel} verification
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              {roleLabel}
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500 shadow-xs" role="status">
          Loading verification details…
        </div>
      ) : (
        <div className="space-y-6">
          {latest && latestStyle && (
            <div className={`rounded-3xl border p-5 shadow-2xs sm:p-6 ${latestStyle.box}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white shadow-2xs">
                    <LatestIcon className={`h-5 w-5 ${latestStyle.iconColor}`} />
                  </span>
                  <div>
                    <p className={`font-display text-base font-bold sm:text-lg ${latestStyle.title}`}>
                      Latest request: <span className="capitalize">{latest.status}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                      Submitted on {new Date(latest.submitted_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold capitalize ${latestStyle.badge}`}>
                  {latest.status}
                </span>
              </div>
              {latest.review_notes && (
                <div className="mt-4 rounded-2xl bg-white/80 px-4 py-3 text-xs text-slate-700 sm:text-sm">
                  <span className="font-semibold text-slate-900">Review note: </span>
                  {latest.review_notes}
                </div>
              )}
            </div>
          )}

          {maySubmit && (
            <form
              onSubmit={submit}
              className="space-y-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-xs sm:p-8"
            >
              <div className="border-b border-slate-100 pb-4">
                <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                  {latest ? 'Submit corrected details' : 'Request verification'}
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Ad no / Roll no
                  <input
                    name="dhiu_id"
                    required
                    minLength={2}
                    maxLength={80}
                    defaultValue={String(details?.dhiu_id ?? '')}
                    placeholder="Enter your Ad no / Roll no"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  UG College
                  <select
                    name="programme"
                    required
                    defaultValue={savedCollege}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
                  >
                    <option value="">Select UG College</option>
                    {collegeOptions.map((college) => (
                      <option key={college} value={college}>
                        {college}
                      </option>
                    ))}
                  </select>
                </label>

                {isHudawi ? (
                  <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                    Graduation year
                    <input
                      name="graduation_year"
                      type="number"
                      required
                      min={1950}
                      max={2100}
                      defaultValue={String(details?.graduation_year ?? '')}
                      placeholder="e.g. 2024"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                    />
                  </label>
                ) : (
                  <>
                    <label className="block text-xs font-semibold text-slate-700">
                      Department
                      <select
                        name="department"
                        required
                        defaultValue={savedDepartment}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
                      >
                        <option value="">Select Department</option>
                        {departmentOptions.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-xs font-semibold text-slate-700">
                      Academic year
                      <input
                        name="academic_year"
                        required
                        maxLength={80}
                        defaultValue={String(details?.academic_year ?? '')}
                        placeholder="e.g. 2026-2027"
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                  </>
                )}
              </div>

              <div className="pt-1">
                <button
                  disabled={busy}
                  className="w-full rounded-full bg-edu-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-edu-600/20 transition-all hover:bg-edu-700 disabled:opacity-50 sm:w-auto"
                >
                  {busy ? 'Submitting…' : 'Submit for review'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-800 sm:text-sm" role="alert">
              {error}
            </p>
          )}

          {history.length > 0 && (
            <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-xs sm:p-6">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Review history
              </h2>
              <ul className="mt-4 space-y-3">
                {history.map((item) => {
                  const itemStyle = STATUS_STYLES[item.status]
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${itemStyle.badge}`}>
                            {item.status}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 sm:text-sm">
                            Ad no / Roll no: {item.submitted_details.dhiu_id}
                          </span>
                        </div>
                        {item.submitted_details.programme && (
                          <p className="text-xs text-slate-600">
                            {item.submitted_details.programme}
                          </p>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 sm:text-right">
                        <p>Submitted {new Date(item.submitted_at).toLocaleDateString()}</p>
                        {item.reviewed_at && (
                          <p className="mt-0.5">
                            Reviewed {new Date(item.reviewed_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {isHudawi && (
            <div className="pt-2">
              <HudawiProfileStudioPage embedded />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
