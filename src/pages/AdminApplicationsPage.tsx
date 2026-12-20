import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Eye, FileDown, FileText } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { openSignedDocument } from '../services/documents/documentService'
import { ExportButtons } from '../components/common/ExportButtons'
import { ProgrammeApplicationModal, type ProgrammeModalData } from '../components/common/ProgrammeApplicationModal'
import { buildProgrammeSections, getProgrammeDisplayTitle } from '../lib/utils/programmeApplicationSections'
import { downloadProgrammeFormPdf } from '../lib/utils/programmeFormPdf'
import type { ExportSection } from '../lib/utils/exportDetails'
import { unifiedCvToExportSections } from '../lib/utils/unifiedCvExport'
import { getUnifiedCvStorageKey } from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'

interface AdminAppDoc {
  document_id: string
  documents: { id: string; original_filename: string; document_type: string } | null
}

interface AdminAppRow {
  id: string
  applicant_id: string
  status: string
  submitted_at: string
  opportunities: {
    title: string
    opportunity_type: string
    institutions: { name: string } | null
  } | null
  profiles: { full_name: string; email: string } | null
  application_documents?: AdminAppDoc[]
  portfolio?: UnifiedCvProfile | null
  hudawiMeta?: { dhiuId?: string | null; graduationYear?: string | null; verified?: boolean }
}

interface TrainingAppRow {
  form_data: unknown
  id: string
  reference_number: string
  intake_year: number
  dhiu_programme: string
  applicant_name: string
  applicant_email: string
  status: string
  internal_notes: string | null
  created_at: string
}

interface ProgrammeAdminRow {
  form_data: unknown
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
}

function ProgrammeDocuments({ formData }: { formData: unknown }) {
  const [error, setError] = useState('')
  const { files, oldFiles } = useMemo(() => {
    const collected: { id: string; name: string }[] = []
    const seenIds = new Set<string>()
    let legacyCount = 0
    function collect(value: unknown) {
      if (!value || typeof value !== 'object') return
      if (Array.isArray(value)) {
        value.forEach(collect)
        return
      }
      const record = value as Record<string, unknown>
      if (typeof record.fileName === 'string') {
        if (typeof record.documentId === 'string') {
          if (!seenIds.has(record.documentId)) {
            seenIds.add(record.documentId)
            collected.push({ id: record.documentId, name: record.fileName })
          }
        } else {
          legacyCount++
        }
        return
      }
      Object.values(record).forEach(collect)
    }
    collect(formData)
    return { files: collected, oldFiles: legacyCount }
  }, [formData])
  return <div className="w-full space-y-2 border-t border-slate-100 pt-3">
    <p className="text-xs font-semibold text-slate-700">Application documents</p>
    {files.map((file) => <button key={file.id} type="button" className="mr-2 rounded-full border border-slate-200 px-3 py-1 text-xs text-edu-700" onClick={() => {
      setError('')
      void openSignedDocument(file.id).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not open document.'))
    }}><Download className="mr-1 inline h-3 w-3" />{file.name}</button>)}
    {oldFiles > 0 && <p className="text-xs text-amber-700">Some files from this older application were not uploaded and must be requested again.</p>}
    {files.length === 0 && oldFiles === 0 && <p className="text-xs text-slate-500">No documents attached.</p>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>
}

const PROGRAMME_ADMIN_STATUSES = [
  'submitted',
  'pending',
  'under_review',
  'waitlisted',
  'approved',
  'rejected',
  'clarification_required',
  'documents_verified',
  'eligible_for_allocation',
  'allocated',
  'shortlisted',
  'selected',
  'not_selected',
] as const

const TRAINING_STATUSES = [
  'submitted',
  'pending',
  'under_review',
  'waitlisted',
  'approved',
  'rejected',
  'clarification_required',
  'shortlisted',
  'selected',
  'not_selected',
] as const

const STATUSES = [
  'all',
  'submitted',
  'under_review',
  'shortlisted',
  'interview',
  'accepted',
  'rejected',
  'withdrawn',
] as const

function getAdminAppPortfolio(row: AdminAppRow): UnifiedCvProfile | null {
  let portfolio = row.portfolio ?? null
  if (!portfolio && row.applicant_id) {
    try {
      const raw = localStorage.getItem(getUnifiedCvStorageKey(row.applicant_id))
      if (raw) portfolio = JSON.parse(raw) as UnifiedCvProfile
    } catch {
      // ignore storage errors
    }
  }
  return portfolio
}

function adminAppToSections(row: AdminAppRow): ExportSection[] {
  const portfolio = getAdminAppPortfolio(row)
  return [
    {
      heading: `${row.profiles?.full_name ?? 'Applicant'} — ${row.opportunities?.title ?? 'Opportunity'}`,
      fields: [
        { label: 'Applicant Name', value: row.profiles?.full_name ?? '—' },
        { label: 'Applicant Email', value: row.profiles?.email ?? '—' },
        { label: 'Opportunity', value: row.opportunities?.title ?? '—' },
        { label: 'Opportunity Type', value: row.opportunities?.opportunity_type ?? '—' },
        { label: 'Institution', value: row.opportunities?.institutions?.name ?? '—' },
        { label: 'Status', value: row.status.replace('_', ' ') },
        { label: 'Submitted On', value: new Date(row.submitted_at).toLocaleString() },
      ],
    },
    ...unifiedCvToExportSections(portfolio),
  ]
}

export function AdminApplicationsPage() {
  const [tab, setTab] = useState<'opportunities' | 'exchange' | 'idsp' | 'training'>('opportunities')
  const [items, setItems] = useState<AdminAppRow[]>([])
  const [progItems, setProgItems] = useState<ProgrammeAdminRow[]>([])
  const [trainingItems, setTrainingItems] = useState<TrainingAppRow[]>([])
  const [filter, setFilter] = useState<string>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [interviewDates, setInterviewDates] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [progLoading, setProgLoading] = useState(true)
  const [trainingLoading, setTrainingLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [previewModal, setPreviewModal] = useState<ProgrammeModalData | null>(null)

  const loadAll = useCallback(async () => {
    if (!supabase) return
    const client = supabase
    setLoading(true)
    setProgLoading(true)
    setTrainingLoading(true)

    const appsPromise = client
      .from('applications')
      .select(
        'id,applicant_id,status,submitted_at,opportunities(title,opportunity_type,institutions(name)),profiles!applications_applicant_id_fkey(full_name,email),application_documents(document_id,documents(id,original_filename,document_type))',
      )
      .order('submitted_at', { ascending: false })
      .limit(100)
      .then(async ({ data, error: fetchError }) => {
        if (fetchError) {
          setError(fetchError.message)
        } else {
          const rows = (data ?? []) as unknown as AdminAppRow[]
          const applicantIds = Array.from(new Set(rows.map((r) => r.applicant_id).filter(Boolean)))
          if (applicantIds.length > 0) {
            const { data: hudawiDocs } = await client
              .from('hudawi_profiles')
              .select('user_id,dhiu_id,graduation_year,verification_status,unified_cv')
              .in('user_id', applicantIds)
            const cvMap = new Map(
              (hudawiDocs ?? []).map((h) => [
                h.user_id as string,
                {
                  cv: h.unified_cv as UnifiedCvProfile | null,
                  meta: {
                    dhiuId: (h.dhiu_id as string | null) ?? null,
                    graduationYear: h.graduation_year ? String(h.graduation_year) : null,
                    verified: h.verification_status === 'verified',
                  },
                },
              ]),
            )
            setItems(
              rows.map((r) => {
                const entry = cvMap.get(r.applicant_id)
                return {
                  ...r,
                  portfolio: entry?.cv ?? null,
                  hudawiMeta: entry?.meta,
                }
              }),
            )
          } else {
            setItems(rows)
          }
        }
        setLoading(false)
      })

    const progPromise = client
      .from('programme_applications')
      .select(
        'id,programme_type,reference_number,applicant_name,applicant_email,intake_label,status,allocated_institution,allocated_department,internal_notes,created_at,form_data',
      )
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (data) setProgItems(data as ProgrammeAdminRow[])
        setProgLoading(false)
      })

    const trainingPromise = client
      .from('training_programme_applications')
      .select(
        'id,reference_number,intake_year,dhiu_programme,applicant_name,applicant_email,status,internal_notes,created_at,form_data',
      )
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (data) setTrainingItems(data as TrainingAppRow[])
        setTrainingLoading(false)
      })

    await Promise.all([appsPromise, progPromise, trainingPromise])
  }, [])

  useEffect(() => {
    void Promise.resolve().then(loadAll)
  }, [loadAll])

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
    const { error: rpcError } = await supabase.rpc('update_application_status', {
      p_application_id: id,
      p_new_status: newStatus,
      p_notes: note || null,
      p_interview_at:
        newStatus === 'interview' && interviewVal
          ? new Date(interviewVal).toISOString()
          : null,
    })
    if (rpcError) {
      setError(rpcError.message)
    } else {
      setActionMessage(`Application updated to ${newStatus.replace('_', ' ')}.`)
      setItems((prev) => prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r)))
      void supabase.functions.invoke('send-notifications').catch(() => {})
    }
    setBusyId(null)
  }

  async function updateProgField(id: string, patch: Partial<ProgrammeAdminRow>) {
    if (!supabase) return
    const { error: upErr } = await supabase
      .from('programme_applications')
      .update(patch)
      .eq('id', id)
    if (!upErr) {
      setProgItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    }
  }

  async function updateTrainingField(id: string, patch: Partial<TrainingAppRow>) {
    if (!supabase) return
    const { error: upErr } = await supabase
      .from('training_programme_applications')
      .update(patch)
      .eq('id', id)
    if (!upErr) {
      setTrainingItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    }
  }

  const exchangeItems = useMemo(
    () => progItems.filter((r) => r.programme_type === 'exchange'),
    [progItems],
  )
  const idspItems = useMemo(
    () => progItems.filter((r) => r.programme_type === 'idsp'),
    [progItems],
  )
  const activeProgItems = tab === 'exchange' ? exchangeItems : idspItems

  const visible = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.status === filter)),
    [filter, items],
  )

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/secure-admin/dashboard"
            className="text-xs font-semibold text-edu-600 hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Applications Overview
          </h1>
        </div>

        {visible.length > 0 && (
          <ExportButtons
            filename="dhiu-applications-report"
            title="Applications Overview Report"
            subtitle={`Filter: ${filter} (${visible.length} application(s))`}
            sections={() => visible.flatMap(adminAppToSections)}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('opportunities')}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'opportunities'
              ? 'bg-edu-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          Opportunity Applications ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('exchange')}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'exchange'
              ? 'bg-edu-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          Exchange ({exchangeItems.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('idsp')}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'idsp'
              ? 'bg-edu-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          IDSEP ({idspItems.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('training')}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'training'
              ? 'bg-edu-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          Morocco Training Programme ({trainingItems.length})
        </button>
      </div>

      {tab === 'exchange' || tab === 'idsp' ? (
        progLoading ? (
          <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
            Loading {tab === 'exchange' ? 'Exchange' : 'IDSEP'} applications…
          </div>
        ) : activeProgItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No {tab === 'exchange' ? 'Exchange' : 'IDSEP'} applications submitted yet.
          </div>
        ) : (
          <div className="space-y-3">
            {activeProgItems.map((row) => (
              <div
                key={row.id}
                className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-edu-700">
                      {row.programme_type} · {row.reference_number}
                    </span>
                    <h3 className="mt-1.5 font-display text-base font-bold text-slate-900">
                      {row.applicant_name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {row.applicant_email} · {row.intake_label} ·{' '}
                      {new Date(row.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewModal({
                          programmeType: row.programme_type,
                          referenceNumber: row.reference_number,
                          applicantName: row.applicant_name,
                          applicantEmail: row.applicant_email,
                          intakeLabel: row.intake_label,
                          status: row.status,
                          allocatedInstitution: row.allocated_institution,
                          allocatedDepartment: row.allocated_department,
                          internalNotes: row.internal_notes,
                          createdAt: row.created_at,
                          formData: row.form_data,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-edu-600" />
                      View Full Form
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProgrammeFormPdf(
                          `${row.programme_type}-${row.reference_number}`,
                          getProgrammeDisplayTitle(row.programme_type),
                          row.reference_number,
                          buildProgrammeSections(row.programme_type, row.form_data, {
                            status: row.status,
                            allocatedInstitution: row.allocated_institution,
                            allocatedDepartment: row.allocated_department,
                            internalNotes: row.internal_notes,
                          }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Download PDF
                    </button>
                    <select
                      value={row.status}
                      onChange={(e) => void updateProgField(row.id, { status: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold capitalize text-slate-700"
                    >
                      {PROGRAMME_ADMIN_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {row.programme_type === 'idsp' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      defaultValue={row.allocated_institution ?? ''}
                      onBlur={(e) =>
                        void updateProgField(row.id, { allocated_institution: e.target.value || null })
                      }
                      placeholder="Approved / Allocated Host College (IDSP)"
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <input
                      defaultValue={row.allocated_department ?? ''}
                      onBlur={(e) =>
                        void updateProgField(row.id, { allocated_department: e.target.value || null })
                      }
                      placeholder="Approved / Allocated Department (IDSP)"
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                )}
                <input
                  defaultValue={row.internal_notes ?? ''}
                  onBlur={(e) =>
                    void updateProgField(row.id, { internal_notes: e.target.value || null })
                  }
                  placeholder="Decision reason / note (optional — visible to student)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
                <ProgrammeDocuments formData={row.form_data} />
              </div>
            ))}
          </div>
        )
      ) : tab === 'training' ? (
        trainingLoading ? (
          <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
            Loading Morocco Training Programme applications…
          </div>
        ) : trainingItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No Morocco Training Programme applications submitted yet.
          </div>
        ) : (
          <div className="space-y-3">
            {trainingItems.map((row) => (
              <div
                key={row.id}
                className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-bold text-edu-700">
                      {row.reference_number}
                    </span>
                    <h3 className="mt-1.5 font-display text-base font-bold text-slate-900">
                      {row.applicant_name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {row.applicant_email} · {row.dhiu_programme} · Intake {row.intake_year} ·{' '}
                      {new Date(row.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewModal({
                          programmeType: 'training',
                          referenceNumber: row.reference_number,
                          applicantName: row.applicant_name,
                          applicantEmail: row.applicant_email,
                          intakeLabel: `${row.dhiu_programme} · Intake ${row.intake_year}`,
                          status: row.status,
                          internalNotes: row.internal_notes,
                          createdAt: row.created_at,
                          formData: row.form_data,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-edu-600" />
                      View Full Form
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProgrammeFormPdf(
                          `training-${row.reference_number}`,
                          getProgrammeDisplayTitle('training'),
                          row.reference_number,
                          buildProgrammeSections('training', row.form_data, {
                            status: row.status,
                            internalNotes: row.internal_notes,
                          }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Download PDF
                    </button>
                    <select
                      value={row.status}
                      onChange={(e) => void updateTrainingField(row.id, { status: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold capitalize text-slate-700"
                    >
                      {TRAINING_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <input
                  defaultValue={row.internal_notes ?? ''}
                  onBlur={(e) =>
                    void updateTrainingField(row.id, { internal_notes: e.target.value || null })
                  }
                  placeholder="Decision reason / note (optional — visible to student)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
                <ProgrammeDocuments formData={row.form_data} />
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
              filter === s
                ? 'bg-edu-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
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
          Loading applications…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <FileText className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2">No applications found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((row) => (
            <article
              key={row.id}
              className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold text-edu-700">
                      {row.opportunities?.title ?? 'Opportunity'}
                    </span>
                    <span className="text-xs text-slate-500">
                      {row.opportunities?.institutions?.name ?? 'Institution'}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900">
                    {row.profiles?.full_name ?? 'Applicant'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {row.profiles?.email ?? ''} · Submitted{' '}
                    {new Date(row.submitted_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(row.application_documents ?? []).map(
                    (ad) =>
                      ad.documents && (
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
                      ),
                  )}
                  <ExportButtons
                    compact
                    filename={`application-${row.profiles?.full_name ?? row.id}`}
                    title={`Application — ${row.profiles?.full_name ?? 'Applicant'}`}
                    subtitle={row.opportunities?.title ?? 'Opportunity'}
                    sections={() => adminAppToSections(row)}
                    cvExport={() => {
                      const cv = getAdminAppPortfolio(row)
                      return cv
                        ? {
                            cv,
                            dhiuId: row.hudawiMeta?.dhiuId,
                            graduationYear: row.hudawiMeta?.graduationYear,
                            verified: row.hudawiMeta?.verified,
                          }
                        : null
                    }}
                  />
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                    {row.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {row.status !== 'withdrawn' && (
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Decision Note / Rejection Reason
                      <input
                        type="text"
                        value={notes[row.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [row.id]: e.target.value }))
                        }
                        placeholder="Required for Reject; optional otherwise..."
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">
                      Interview Date &amp; Time (for Interview action)
                      <input
                        type="datetime-local"
                        value={interviewDates[row.id] ?? ''}
                        onChange={(e) =>
                          setInterviewDates((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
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
                      onClick={() => void updateAppStatus(row.id, 'under_review')}
                      className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Under Review
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(row.id, 'shortlisted')}
                      className="rounded-full bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      Shortlist
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(row.id, 'interview')}
                      className="rounded-full bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Schedule Interview
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(row.id, 'accepted')}
                      className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Approve / Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateAppStatus(row.id, 'rejected')}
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
        </>
      )}
      <ProgrammeApplicationModal data={previewModal} onClose={() => setPreviewModal(null)} />
    </div>
  )
}
