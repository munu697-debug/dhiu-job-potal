import { useCallback, useEffect, useState } from 'react'
import { Calendar, Download, Eye, Users, X } from 'lucide-react'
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

export function InstitutionApplicationsPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [items, setItems] = useState<InstitutionApplicationRow[]>([])
  const [filter, setFilter] = useState<string>('all')
  const [viewingApp, setViewingApp] = useState<InstitutionApplicationRow | null>(null)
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
        const [{ data: hudawiDocs }, { data: cvDocs }] = await Promise.all([
          supabase
            .from('hudawi_profiles')
            .select('user_id,dhiu_id,graduation_year,verification_status,unified_cv')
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
            const isHudawi = Boolean(entry)
            return {
              ...r,
              portfolio: entry?.cv ?? null,
              hudawiMeta: entry?.meta,
              uploadedCv: isHudawi ? (uploadedCvMap.get(r.applicant_id) ?? null) : null,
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

  const visible =
    filter === 'all' ? items : items.filter((item) => item.status === filter)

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
            filename="institution-applicants-report"
            title="Institution Applicants Report"
            subtitle={`Filter: ${filter} (${visible.length} applicant(s))`}
            sections={() => visible.flatMap(institutionAppToSections)}
          />
        )}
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
                    View Form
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
