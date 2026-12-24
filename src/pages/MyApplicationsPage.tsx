import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Clock, Eye, FileDown, FileText, Pencil } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
import { ProgrammeApplicationModal, type ProgrammeModalData } from '../components/common/ProgrammeApplicationModal'
import { buildProgrammeSections, getProgrammeDisplayTitle } from '../lib/utils/programmeApplicationSections'
import { downloadProgrammeFormPdf } from '../lib/utils/programmeFormPdf'
import type { OpportunityType } from '../types/opportunity'

interface ApplicationEvent {
  id: string
  previous_status: string | null
  new_status: string
  notes: string | null
  created_at: string
}

interface ApplicantApplication {
  id: string
  status: string
  cover_letter: string | null
  interview_at: string | null
  submitted_at: string
  opportunities: {
    id: string
    title: string
    slug: string
    opportunity_type: OpportunityType
    location: string
    institutions: { name: string } | null
  } | null
  application_events: ApplicationEvent[]
}

interface TrainingApplication {
  id: string
  reference_number: string
  intake_year: number
  dhiu_programme: string
  applicant_name: string
  applicant_email: string
  status: string
  internal_notes: string | null
  created_at: string
  form_data: unknown
}

interface ProgrammeApplication {
  id: string
  programme_type: 'exchange' | 'idsp' | 'training'
  reference_number: string
  applicant_name: string
  applicant_email: string
  intake_label: string
  status: string
  allocated_institution: string | null
  allocated_department: string | null
  internal_notes: string | null
  created_at: string
  form_data: unknown
}

const STATUS_BADGE: Record<string, string> = {
  submitted: 'bg-edu-50 text-edu-700',
  pending: 'bg-edu-50 text-edu-700',
  under_review: 'bg-amber-50 text-amber-800',
  clarification_required: 'bg-amber-50 text-amber-800',
  shortlisted: 'bg-sky-50 text-sky-700',
  interview: 'bg-indigo-50 text-indigo-700',
  approved: 'bg-emerald-50 text-emerald-700',
  allocated: 'bg-emerald-50 text-emerald-700',
  selected: 'bg-emerald-50 text-emerald-700',
  accepted: 'bg-emerald-50 text-emerald-700',
  waitlisted: 'bg-slate-100 text-slate-700',
  not_selected: 'bg-red-50 text-red-700',
  rejected: 'bg-red-50 text-red-700',
  withdrawn: 'bg-slate-100 text-slate-600',
}

const LOCKED_PROGRAMME_STATUSES = new Set(['approved', 'selected', 'allocated'])

function fetchMyApplications(userId: string) {
  return supabase!.from('applications')
    .select('id,status,cover_letter,interview_at,submitted_at,opportunities(id,title,slug,opportunity_type,location,institutions(name)),application_events(id,previous_status,new_status,notes,created_at)')
    .eq('applicant_id', userId)
    .order('submitted_at', { ascending: false })
}

export function MyApplicationsPage() {
  const { session, role, isZahrawiyya } = useAuth()
  const userId = session?.user.id
  const [items, setItems] = useState<ApplicantApplication[]>([])
  const [trainingItems, setTrainingItems] = useState<TrainingApplication[]>([])
  const [progItems, setProgItems] = useState<ProgrammeApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [previewModal, setPreviewModal] = useState<ProgrammeModalData | null>(null)

  const browsePath =
    role === 'hudawi'
      ? '/hudawi/jobs'
      : role === 'degree_student'
        ? '/student/exchange'
        : role === 'pg_student'
          ? '/pg/exchange'
          : '/jobs'

  const reload = useCallback(async () => {
    if (!supabase || !userId) return
    setLoading(true)
    setError('')
    const [appRes, trainingRes, progRes] = await Promise.all([
      fetchMyApplications(userId),
      supabase
        .from('training_programme_applications')
        .select('id,reference_number,intake_year,dhiu_programme,applicant_name,applicant_email,status,internal_notes,created_at,form_data')
        .eq('applicant_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('programme_applications')
        .select('id,programme_type,reference_number,applicant_name,applicant_email,intake_label,status,allocated_institution,allocated_department,internal_notes,created_at,form_data')
        .eq('applicant_id', userId)
        .order('created_at', { ascending: false }),
    ])

    if (appRes.error) setError(appRes.error.message)
    else setItems((appRes.data ?? []) as unknown as ApplicantApplication[])

    if (!trainingRes.error && trainingRes.data) {
      setTrainingItems(trainingRes.data as TrainingApplication[])
    }
    if (!progRes.error && progRes.data) {
      setProgItems(progRes.data as ProgrammeApplication[])
    }
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function withdraw(id: string) {
    if (!supabase || !userId) return
    setBusyId(id)
    setError('')
    setMessage('')
    const { error: rpcError } = await supabase.rpc('withdraw_application', {
      p_application_id: id,
    })
    if (rpcError) setError(rpcError.message)
    else {
      setMessage('Application withdrawn.')
      const { data, error: refreshError } = await fetchMyApplications(userId)
      if (refreshError) setError(refreshError.message)
      else setItems((data ?? []) as unknown as ApplicantApplication[])
    }
    setBusyId(null)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            My Applications
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(role === 'hudawi' || role === 'pg_student') && (
            <Link
              to={role === 'pg_student' ? '/pg/cv' : '/hudawi/cv'}
              className="rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              {role === 'pg_student'
                ? 'PG Portfolio'
                : isZahrawiyya
                  ? 'Zahrawiyya Portfolio'
                  : 'Hudawi Portfolio'}
            </Link>
          )}
          <Link
            to={browsePath}
            className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
          >
            Browse Opportunities
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-2xl bg-edu-50 p-4 text-sm text-edu-800">
          {message}
        </p>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading applications…
        </div>
      ) : items.length === 0 && trainingItems.length === 0 && progItems.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 font-display text-base font-bold text-slate-900">
            No applications submitted yet
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {progItems.map((p) => {
            const isLocked = LOCKED_PROGRAMME_STATUSES.has(p.status)
            const editPath =
              p.programme_type === 'idsp'
                ? `/student/idsp?edit=${p.id}`
                : p.programme_type === 'exchange'
                  ? role === 'pg_student'
                    ? `/pg/exchange/apply?edit=${p.id}`
                    : `/student/exchange/apply?edit=${p.id}`
                  : `/hudawi/training/apply?edit=${p.id}`

            return (
              <article
                key={p.id}
                className="rounded-3xl border border-edu-100 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-edu-700">
                        {p.programme_type} · {p.reference_number}
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${
                          STATUS_BADGE[p.status] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {p.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                      {getProgrammeDisplayTitle(p.programme_type)}
                    </h2>
                    <p className="text-xs text-slate-500">{p.intake_label}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewModal({
                          programmeType: p.programme_type,
                          referenceNumber: p.reference_number,
                          applicantName: p.applicant_name,
                          applicantEmail: p.applicant_email,
                          intakeLabel: p.intake_label,
                          status: p.status,
                          allocatedInstitution: p.allocated_institution,
                          allocatedDepartment: p.allocated_department,
                          internalNotes: p.internal_notes,
                          createdAt: p.created_at,
                          formData: p.form_data,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-edu-600" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProgrammeFormPdf(
                          `${p.programme_type}-${p.reference_number}`,
                          getProgrammeDisplayTitle(p.programme_type),
                          p.reference_number,
                          buildProgrammeSections(p.programme_type, p.form_data, {
                            status: p.status,
                            allocatedInstitution: p.allocated_institution,
                            allocatedDepartment: p.allocated_department,
                            internalNotes: p.internal_notes,
                          }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      PDF
                    </button>
                    {!isLocked && (
                      <Link
                        to={editPath}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5 text-edu-600" />
                        Edit
                      </Link>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-edu-600" />
                    Submitted {new Date(p.created_at).toLocaleDateString()}
                  </span>
                </div>
                {p.allocated_institution && (
                  <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                    Approved College: {p.allocated_institution}
                    {p.allocated_department ? ` · Department: ${p.allocated_department}` : ''}
                  </p>
                )}
                {p.internal_notes && (
                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    Admin Reason / Note: {p.internal_notes}
                  </p>
                )}
              </article>
            )
          })}
          {trainingItems.map((t) => {
            const isLocked = LOCKED_PROGRAMME_STATUSES.has(t.status)
            return (
              <article
                key={t.id}
                className="rounded-3xl border border-edu-100 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold text-edu-700">
                        Training Programme · {t.reference_number}
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${
                          STATUS_BADGE[t.status] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {t.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                      One-Year Training Programme — Mohammed VI Institute, Morocco
                    </h2>
                    <p className="text-xs text-slate-500">
                      {t.dhiu_programme} · Intake {t.intake_year}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewModal({
                          programmeType: 'training',
                          referenceNumber: t.reference_number,
                          applicantName: t.applicant_name,
                          applicantEmail: t.applicant_email,
                          intakeLabel: `${t.dhiu_programme} · Intake ${t.intake_year}`,
                          status: t.status,
                          internalNotes: t.internal_notes,
                          createdAt: t.created_at,
                          formData: t.form_data,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-edu-600" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProgrammeFormPdf(
                          `training-${t.reference_number}`,
                          getProgrammeDisplayTitle('training'),
                          t.reference_number,
                          buildProgrammeSections('training', t.form_data, {
                            status: t.status,
                            internalNotes: t.internal_notes,
                          }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      PDF
                    </button>
                    {!isLocked && (
                      <Link
                        to={`/hudawi/training/apply?edit=${t.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5 text-edu-600" />
                        Edit
                      </Link>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-edu-600" />
                    Submitted {new Date(t.created_at).toLocaleDateString()}
                  </span>
                </div>
                {t.internal_notes && (
                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    Admin Reason / Note: {t.internal_notes}
                  </p>
                )}
              </article>
            )
          })}
          {items.map((app) => {
            const opp = app.opportunities
            const canWithdraw = ![
              'withdrawn',
              'accepted',
              'rejected',
            ].includes(app.status)
            const sortedEvents = [...(app.application_events ?? [])].sort(
              (a, b) =>
                new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
            )

            return (
              <article
                key={app.id}
                className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {opp && (
                        <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold text-edu-700">
                          {OPPORTUNITY_TYPE_LABELS[opp.opportunity_type]}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${
                          STATUS_BADGE[app.status] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {app.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                      {opp ? (
                        <Link
                          to={`/opportunities/${opp.slug}`}
                          className="hover:text-edu-600"
                        >
                          {opp.title}
                        </Link>
                      ) : (
                        'Opportunity'
                      )}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {opp?.institutions?.name ?? 'Institution'} · {opp?.location ?? ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(app.status === 'rejected' || app.status === 'withdrawn') && opp && (
                      <Link
                        to={`/opportunities/${opp.slug}`}
                        className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-edu-700"
                      >
                        Reapply
                      </Link>
                    )}
                    {canWithdraw && (
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void withdraw(app.id)}
                        className="rounded-full border border-red-200 px-4 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-edu-600" />
                    Submitted {new Date(app.submitted_at).toLocaleDateString()}
                  </span>
                  {app.interview_at && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700">
                      <Calendar className="h-3.5 w-3.5" />
                      Interview: {new Date(app.interview_at).toLocaleString()}
                    </span>
                  )}
                </div>

                {app.status === 'rejected' && (
                  <div className="mt-4 rounded-2xl border border-red-100 bg-red-50/70 p-3.5 text-xs text-red-900">
                    <p className="font-bold">Application Rejected</p>
                    <p className="mt-0.5 text-red-800">
                      Reason:{' '}
                      {sortedEvents.find((ev) => ev.new_status === 'rejected')?.notes ||
                        'No reason provided by the institution.'}
                    </p>
                  </div>
                )}

                {app.status === 'accepted' && (
                  <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
                    <p className="font-bold">Application Accepted</p>
                    {sortedEvents.find((ev) => ev.new_status === 'accepted')?.notes && (
                      <p className="mt-0.5 text-emerald-800">
                        {sortedEvents.find((ev) => ev.new_status === 'accepted')?.notes}
                      </p>
                    )}
                  </div>
                )}

                {(app.status === 'shortlisted' || app.status === 'interview') && (
                  <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs text-indigo-900">
                    <p className="font-bold capitalize">
                      {app.status === 'interview' ? 'Interview Scheduled' : 'Shortlisted'}
                    </p>
                    {sortedEvents.find((ev) => ev.new_status === app.status)?.notes && (
                      <p className="mt-0.5 text-indigo-800">
                        {sortedEvents.find((ev) => ev.new_status === app.status)?.notes}
                      </p>
                    )}
                  </div>
                )}

                {sortedEvents.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Status History
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                      {sortedEvents.map((ev) => (
                        <li key={ev.id}>
                          <span className="font-semibold capitalize text-slate-800">
                            {ev.new_status.replace('_', ' ')}
                          </span>{' '}
                          · {new Date(ev.created_at).toLocaleString()}
                          {ev.notes ? ` — ${ev.notes}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
      <ProgrammeApplicationModal data={previewModal} onClose={() => setPreviewModal(null)} />
    </div>
  )
}
