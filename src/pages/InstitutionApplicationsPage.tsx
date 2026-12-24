import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calendar, Download, Eye, Search, Users, X } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import { openSignedDocument } from '../services/documents/documentService'
import { ExportButtons } from '../components/common/ExportButtons'
import { WhatsAppLink } from '../components/common/WhatsAppLink'
import type { ExportSection } from '../lib/utils/exportDetails'
import { getApplicationStatusBadgeClass } from '../lib/utils/applicationStatus'
import { unifiedCvToExportSections } from '../lib/utils/unifiedCvExport'
import { getUnifiedCvStorageKey } from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'

interface AttachedDoc {
  document_id: string
  documents: {
    id: string
    original_filename: string
    document_type: string
  } | null
}

interface InstitutionApplicationRow {
  id: string
  opportunity_id: string
  applicant_id: string
  cover_letter: string | null
  status: string
  interview_at: string | null
  submitted_at: string
  opportunities: { id: string; title: string; opportunity_type: string } | null
  profiles: { full_name: string; email: string; phone: string | null } | null
  application_documents: AttachedDoc[]
  portfolio?: UnifiedCvProfile | null
  hudawiMeta?: { dhiuId?: string | null; graduationYear?: string | null; verified?: boolean }
  uploadedCv?: { id: string; original_filename: string } | null
}

const STATUS_FILTERS = [
  'all',
  'submitted',
  'under_review',
  'shortlisted',
  'interview',
  'accepted',
  'rejected',
] as const

function getApplicantPortfolio(app: InstitutionApplicationRow): UnifiedCvProfile | null {
  if (app.portfolio) return app.portfolio
  if (app.applicant_id) {
    try {
      const raw = localStorage.getItem(getUnifiedCvStorageKey(app.applicant_id))
      if (raw) return JSON.parse(raw) as UnifiedCvProfile
    } catch {
      // ignore storage errors
    }
  }
  return null
}

function institutionAppToSections(app: InstitutionApplicationRow): ExportSection[] {
  return [
    {
      heading: `${app.profiles?.full_name ?? 'Applicant'} — ${app.opportunities?.title ?? 'Opportunity'}`,
      fields: [
        { label: 'Applicant Name', value: app.profiles?.full_name ?? '—' },
        { label: 'Email', value: app.profiles?.email ?? '—' },
        { label: 'Phone', value: app.profiles?.phone ?? 'Not provided' },
        { label: 'Opportunity', value: app.opportunities?.title ?? '—' },
        { label: 'Status', value: app.status.replace('_', ' ') },
        { label: 'Submitted On', value: new Date(app.submitted_at).toLocaleString() },
        {
          label: 'Interview Scheduled',
          value: app.interview_at ? new Date(app.interview_at).toLocaleString() : 'Not scheduled',
        },
        { label: 'Cover Letter', value: app.cover_letter ?? '—' },
      ],
    },
    ...unifiedCvToExportSections(getApplicantPortfolio(app)),
  ]
}

function institutionAppToExcelRow(app: InstitutionApplicationRow) {
  const portfolio = getApplicantPortfolio(app)
  return {
    'Applicant Name': app.profiles?.full_name ?? '',
    Email: app.profiles?.email ?? '',
    Phone: app.profiles?.phone ?? '',
    'Vacancy / Job Title': app.opportunities?.title ?? '',
    'Opportunity Type': app.opportunities?.opportunity_type ?? '',
    Status: app.status.replace('_', ' '),
    'Submitted On': new Date(app.submitted_at).toLocaleString(),
    'Interview Scheduled': app.interview_at
      ? new Date(app.interview_at).toLocaleString()
      : 'Not scheduled',
    'DHIU ID': app.hudawiMeta?.dhiuId ?? '',
    'Graduation Year': app.hudawiMeta?.graduationYear ?? '',
    Verified: app.hudawiMeta?.verified ? 'Yes' : 'No',
    'UG Campus': portfolio?.ugCampus ?? '',
    'PG Department': portfolio?.pgDepartment ?? '',
    District: portfolio?.personal?.district ?? '',
    State: portfolio?.personal?.state ?? '',
    'Cover Letter': app.cover_letter ?? '',
  }
}

export function InstitutionApplicationsPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [items, setItems] = useState<InstitutionApplicationRow[]>([])
  const [filter, setFilter] = useState<string>('all')
  const [opportunityFilter, setOpportunityFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewingApp, setViewingApp] = useState<InstitutionApplicationRow | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [interviewDates, setInterviewDates] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!supabase || !userId) return
    setLoading(true)
    setError('')

    const { data, error: fetchError } = await supabase
      .from('applications')
      .select(
        'id,opportunity_id,applicant_id,cover_letter,status,interview_at,submitted_at,opportunities(id,title,opportunity_type),profiles!applications_applicant_id_fkey(full_name,email,phone),application_documents(document_id,documents(id,original_filename,document_type))',
      )
      .order('submitted_at', { ascending: false })
      .limit(100)

    if (fetchError) {
      setError(fetchError.message)
    } else {
      const rows = (data ?? []) as unknown as InstitutionApplicationRow[]
      const applicantIds = Array.from(new Set(rows.map((r) => r.applicant_id).filter(Boolean)))
      if (applicantIds.length > 0) {
        const [{ data: hudawiDocs }, { data: studentDocs }, { data: cvDocs }] = await Promise.all([
          supabase
            .from('hudawi_profiles')
            .select('user_id,dhiu_id,graduation_year,verification_status,unified_cv')
            .in('user_id', applicantIds),
          supabase
            .from('student_profiles')
            .select('user_id,dhiu_id,academic_year,verification_status,unified_cv')
            .in('user_id', applicantIds),
          supabase
            .from('documents')
            .select('id,owner_id,original_filename')
            .in('owner_id', applicantIds)
            .eq('document_type', 'cv')
            .eq('upload_status', 'uploaded')
            .order('created_at', { ascending: false }),
        ])
        const cvMap = new Map(
          (hudawiDocs ?? []).map((h) => [
            h.user_id as string,
            {
              cv: h.unified_cv as UnifiedCvProfile | null,
              meta: {
                dhiuId: (h.dhiu_id as string | null) ?? null,
                graduationYear: h.graduation_year ? String(h.graduation_year) : null,
                verified:
                  h.verification_status === 'approved' ||
                  h.verification_status === 'verified',
              },
            },
          ]),
        )
        for (const s of studentDocs ?? []) {
          const uid = s.user_id as string
          if (!cvMap.has(uid)) {
            cvMap.set(uid, {
              cv: (s.unified_cv as UnifiedCvProfile | null) ?? null,
              meta: {
                dhiuId: (s.dhiu_id as string | null) ?? null,
                graduationYear: (s.academic_year as string | null) ?? null,
                verified:
                  s.verification_status === 'approved' ||
                  s.verification_status === 'verified',
              },
            })
          }
        }
        const uploadedCvMap = new Map<string, { id: string; original_filename: string }>()
        for (const doc of cvDocs ?? []) {
          const uid = doc.owner_id as string
          if (!uploadedCvMap.has(uid)) {
            uploadedCvMap.set(uid, {
              id: doc.id as string,
              original_filename: doc.original_filename as string,
            })
          }
        }
        setItems(
          rows.map((r) => {
            const entry = cvMap.get(r.applicant_id)
            const hasApplicantProfile = Boolean(entry)
            return {
              ...r,
              portfolio: entry?.cv ?? null,
              hudawiMeta: entry?.meta,
              uploadedCv: hasApplicantProfile ? (uploadedCvMap.get(r.applicant_id) ?? null) : null,
            }
          }),
        )
      } else {
        setItems(rows)
      }
    }
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  const vacancyOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items) {
      if (item.opportunity_id && !map.has(item.opportunity_id)) {
        map.set(item.opportunity_id, item.opportunities?.title ?? 'Opportunity')
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }))
  }, [items])

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false
      if (opportunityFilter !== 'all' && item.opportunity_id !== opportunityFilter) {
        return false
      }
      if (!q) return true
      return (
        (item.profiles?.full_name ?? '').toLowerCase().includes(q) ||
        (item.profiles?.email ?? '').toLowerCase().includes(q) ||
        (item.profiles?.phone ?? '').toLowerCase().includes(q) ||
        (item.opportunities?.title ?? '').toLowerCase().includes(q)
      )
    })
  }, [items, filter, opportunityFilter, searchQuery])

  const selectedVacancyTitle =
    opportunityFilter === 'all'
      ? 'All Vacancies'
      : (vacancyOptions.find((v) => v.id === opportunityFilter)?.title ?? 'Selected Vacancy')

  async function updateAppStatus(
    id: string,
    newStatus: 'under_review' | 'shortlisted' | 'interview' | 'rejected' | 'accepted',
  ) {
    if (!supabase) return
    const note = (notes[id] ?? '').trim()
    if (newStatus === 'rejected' && !note) {
      setError('Please enter a rejection reason in Decision Note before rejecting.')
      return
    }
    const interviewVal = interviewDates[id]
    if (newStatus === 'interview' && !interviewVal) {
      setError('Select an interview date and time before scheduling.')
      return
    }
    setBusyId(id)
    setError('')
    setActionMessage('')
    const nextInterviewIso =
      newStatus === 'interview' && interviewVal
        ? new Date(interviewVal).toISOString()
        : null
    const { error: rpcError } = await supabase.rpc('update_application_status', {
      p_application_id: id,
      p_new_status: newStatus,
      p_notes: note || null,
      p_interview_at: nextInterviewIso,
    })
    if (rpcError) {
      setError(rpcError.message)
    } else {
      setActionMessage(`Application updated to ${newStatus.replace('_', ' ')}.`)
      setItems((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                status: newStatus,
                interview_at: nextInterviewIso ?? r.interview_at,
              }
            : r,
        ),
      )
      void supabase.functions.invoke('send-notifications').catch(() => {})
    }
    setBusyId(null)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Applicant Management
          </h1>
        </div>

        {visible.length > 0 && (
          <ExportButtons
            filename={
              opportunityFilter === 'all'
                ? 'institution-applicants-report'
                : `applicants-${selectedVacancyTitle}`
            }
            title="Institution Applicants Report"
            subtitle={`Vacancy: ${selectedVacancyTitle} · Status: ${filter} (${visible.length} applicant(s))`}
            sections={() => visible.flatMap(institutionAppToSections)}
            excelRows={() => visible.map(institutionAppToExcelRow)}
            excelSheetName="Applicants"
          />
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search applicant name, email, phone, or job title..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-edu-600 focus:bg-white focus:outline-none"
          />
        </label>
        <select
          aria-label="Filter by vacancy"
          value={opportunityFilter}
          onChange={(e) => setOpportunityFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-edu-600 focus:outline-none sm:w-72"
        >
          <option value="all">All Vacancies ({items.length})</option>
          {vacancyOptions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((tab) => {
          const count =
            tab === 'all'
              ? items.length
              : items.filter((i) => i.status === tab).length
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full px-4 py-2 text-xs font-semibold capitalize transition-colors ${
                filter === tab
                  ? 'bg-edu-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.replace('_', ' ')} ({count})
            </button>
          )
        })}
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {actionMessage && (
        <p role="status" className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
          {actionMessage}
        </p>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading applicants…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 font-display text-base font-bold text-slate-900">
            No applications in this status
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((app) => (
            <article
              key={app.id}
              className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold text-edu-700">
                    {app.opportunities?.title ?? 'Opportunity'}
                  </span>
                  <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                    {app.profiles?.full_name ?? 'Applicant'}
                  </h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{app.profiles?.email ?? ''}</span>
                    {app.profiles?.phone && (
                      <>
                        <span>·</span>
                        <WhatsAppLink number={app.profiles.phone} />
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(app.application_documents ?? []).map((ad) =>
                    ad.documents ? (
                      <button
                        key={ad.document_id}
                        type="button"
                        onClick={() => void openSignedDocument(ad.documents!.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-edu-200 bg-edu-50 px-3 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                        title={ad.documents.original_filename}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {ad.documents.document_type === 'cv' ? 'CV' : ad.documents.original_filename}
                      </button>
                    ) : null,
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingApp(app)}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-edu-600" />
                    View Profile &amp; CV
                  </button>
                  <ExportButtons
                    compact
                    filename={`applicant-${app.profiles?.full_name ?? app.id}`}
                    title={`Applicant Details — ${app.profiles?.full_name ?? 'Applicant'}`}
                    subtitle={app.opportunities?.title ?? 'Opportunity'}
                    sections={() => institutionAppToSections(app)}
                    cvExport={() => {
                      const cv = getApplicantPortfolio(app)
                      return cv
                        ? {
                            cv,
                            dhiuId: app.hudawiMeta?.dhiuId,
                            graduationYear: app.hudawiMeta?.graduationYear,
                            verified: app.hudawiMeta?.verified,
                          }
                        : null
                    }}
                  />
                  {app.uploadedCv &&
                    !(app.application_documents ?? []).some(
                      (ad) => ad.documents?.id === app.uploadedCv?.id,
                    ) && (
                      <button
                        type="button"
                        onClick={() =>
                          void openSignedDocument(app.uploadedCv!.id).catch((err: unknown) =>
                            setError(
                              err instanceof Error ? err.message : 'Could not open uploaded CV.',
                            ),
                          )
                        }
                        title={app.uploadedCv.original_filename}
                        className="inline-flex items-center gap-1 rounded-full border border-edu-200 bg-edu-50 px-3 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Uploaded CV
                      </button>
                    )}
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${getApplicationStatusBadgeClass(app.status)}`}
                  >
                    {app.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {app.cover_letter && (
                <p className="mt-3 rounded-2xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                  {app.cover_letter}
                </p>
              )}

              {app.application_documents && app.application_documents.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {app.application_documents.map((ad) =>
                    ad.documents ? (
                      <button
                        key={ad.document_id}
                        type="button"
                        onClick={() => void openSignedDocument(ad.documents!.id)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {ad.documents.original_filename}
                      </button>
                    ) : null,
                  )}
                </div>
              )}

              {app.interview_at && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                  <Calendar className="h-3.5 w-3.5" />
                  Scheduled Interview: {new Date(app.interview_at).toLocaleString()}
                </p>
              )}

              {app.status !== 'withdrawn' && (
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Decision Note / Rejection Reason
                      <input
                        type="text"
                        value={notes[app.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        placeholder="Required for Reject; optional otherwise..."
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">
                      Interview Date &amp; Time (for Interview action)
                      <input
                        type="datetime-local"
                        value={interviewDates[app.id] ?? ''}
                        onChange={(e) =>
                          setInterviewDates((prev) => ({
                            ...prev,
                            [app.id]: e.target.value,
                          }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(app.id, 'under_review')}
                      className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Under Review
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(app.id, 'shortlisted')}
                      className="rounded-full bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      Shortlist
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(app.id, 'interview')}
                      className="rounded-full bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Schedule Interview
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(app.id, 'accepted')}
                      className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Approve / Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(app.id, 'rejected')}
                      className="rounded-full border border-red-200 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}

            </article>
          ))}
        </div>
      )}

      {/* Applicant Full Form & Portfolio Modal */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold text-edu-600">
                  {viewingApp.opportunities?.title ?? 'Application'}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                  {viewingApp.profiles?.full_name ?? 'Applicant'}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{viewingApp.profiles?.email ?? ''}</span>
                  {viewingApp.profiles?.phone && (
                    <>
                      <span>·</span>
                      <WhatsAppLink number={viewingApp.profiles.phone} />
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingApp(null)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {institutionAppToSections(viewingApp).map((sec) => (
                <div key={sec.heading} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-edu-700">
                      {sec.heading}
                    </h3>
                    {sec.imageDataUrl && (
                      <img
                        src={sec.imageDataUrl}
                        alt="Applicant"
                        className="h-16 w-14 rounded-xl border border-slate-200 object-cover"
                      />
                    )}
                  </div>
                  <dl className="mt-2.5 grid gap-2 text-xs">
                    {sec.fields.map((f) => (
                      <div key={f.label} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                        <dt className="w-44 shrink-0 font-semibold text-slate-600">{f.label}:</dt>
                        <dd className="text-slate-900">{f.value || '—'}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
