import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, FileDown, FileSpreadsheet, FileText, MoreVertical, Search } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { openSignedDocument } from '../services/documents/documentService'
import { ExportButtons } from '../components/common/ExportButtons'
import { WhatsAppLink } from '../components/common/WhatsAppLink'
import { ProgrammeApplicationModal, type ProgrammeModalData } from '../components/common/ProgrammeApplicationModal'
import { buildProgrammeSections, getProgrammeDisplayTitle } from '../lib/utils/programmeApplicationSections'
import { downloadProgrammeFormPdf } from '../lib/utils/programmeFormPdf'
import { getApplicationStatusBadgeClass } from '../lib/utils/applicationStatus'
import { IDSP_DEPARTMENTS } from '../data/programmeFormsData'
import {
  downloadExcelReport,
  downloadPdfReport,
  downloadWordReport,
  type ExportSection,
} from '../lib/utils/exportDetails'
import { unifiedCvToExportSections } from '../lib/utils/unifiedCvExport'
import {
  downloadUnifiedCvPdf,
  downloadUnifiedCvWord,
  getUnifiedCvStorageKey,
} from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'

interface AdminAppDoc {
  document_id: string
  documents: { id: string; original_filename: string; document_type: string } | null
}

interface AdminAppRow {
  id: string
  opportunity_id: string
  applicant_id: string
  status: string
  submitted_at: string
  opportunities: {
    id: string
    title: string
    opportunity_type: string
    organization_name: string | null
    institutions: { name: string } | null
  } | null
  profiles: { full_name: string; email: string; phone: string | null } | null
  application_documents?: AdminAppDoc[]
  fallbackCvDoc?: { id: string; original_filename: string; document_type: string } | null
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

function getDocumentBadgeStyle(filename: string): { ext: string; badgeClass: string } {
  const ext = filename.split('.').pop()?.trim().toUpperCase() || 'FILE'
  if (ext === 'PDF') {
    return { ext, badgeClass: 'bg-red-50 text-red-600' }
  }
  if (ext === 'JPG' || ext === 'JPEG' || ext === 'PNG' || ext === 'WEBP') {
    return { ext, badgeClass: 'bg-edu-50 text-edu-600' }
  }
  return { ext: ext.slice(0, 4), badgeClass: 'bg-slate-100 text-slate-600' }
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
  return (
    <div className="w-full space-y-2.5 border-t border-slate-100 pt-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
        DOCUMENTS ({files.length})
      </p>
      {files.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {files.map((file) => {
            const { ext, badgeClass } = getDocumentBadgeStyle(file.name)
            return (
              <button
                key={file.id}
                type="button"
                title={file.name}
                onClick={() => {
                  setError('')
                  void openSignedDocument(file.id).catch((err: unknown) =>
                    setError(err instanceof Error ? err.message : 'Could not open document.'),
                  )
                }}
                className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-edu-300 hover:bg-slate-50"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold uppercase ${badgeClass}`}
                >
                  {ext}
                </span>
                <span className="truncate text-xs font-medium text-slate-700">{file.name}</span>
              </button>
            )
          })}
        </div>
      )}
      {oldFiles > 0 && (
        <p className="text-xs text-amber-700">
          Some files from this older application were not uploaded and must be requested again.
        </p>
      )}
      {files.length === 0 && oldFiles === 0 && (
        <p className="text-xs text-slate-500">No documents attached.</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

const PROGRAMME_STATUS_OPTIONS = [
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlist' },
  { value: 'approved', label: 'Accept' },
  { value: 'rejected', label: 'Reject' },
] as const

type ProgrammeStatusChoice = (typeof PROGRAMME_STATUS_OPTIONS)[number]['value']

function getStatusDisplayLabel(status: string): string {
  if (status === 'approved') return 'Accepted'
  if (status === 'under_review') return 'Under review'
  if (status === 'shortlisted') return 'Shortlisted'
  if (status === 'rejected') return 'Rejected'
  return status.replaceAll('_', ' ')
}

function formatAppliedDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getIdspAllocationOptions(
  formData: unknown,
  currentInstitution: string | null,
  currentDepartment: string | null,
): {
  colleges: { value: string; label: string }[]
  departments: { value: string; label: string }[]
} {
  const fd = (formData && typeof formData === 'object' ? formData : {}) as Record<string, unknown>
  const pr = (fd.preferences && typeof fd.preferences === 'object' ? fd.preferences : {}) as Record<
    string,
    unknown
  >
  const ac = (fd.academic && typeof fd.academic === 'object' ? fd.academic : {}) as Record<
    string,
    unknown
  >

  const colleges: { value: string; label: string }[] = []
  const seenColleges = new Set<string>()
  const prefEntries: [string, unknown][] = [
    ['1st Choice', pr.pref1],
    ['2nd Choice', pr.pref2],
    ['3rd Choice', pr.pref3],
  ]
  for (const [prefix, val] of prefEntries) {
    if (typeof val === 'string' && val.trim() && !seenColleges.has(val)) {
      seenColleges.add(val)
      colleges.push({ value: val, label: `${prefix}: ${val}` })
    }
  }
  if (currentInstitution && !seenColleges.has(currentInstitution)) {
    colleges.push({ value: currentInstitution, label: currentInstitution })
  }

  const departments: { value: string; label: string }[] = []
  const seenDepts = new Set<string>()
  if (typeof pr.preferredDept === 'string' && pr.preferredDept.trim()) {
    seenDepts.add(pr.preferredDept)
    departments.push({
      value: pr.preferredDept,
      label: `Preferred: ${pr.preferredDept}`,
    })
  }
  if (
    typeof ac.department === 'string' &&
    ac.department.trim() &&
    !seenDepts.has(ac.department)
  ) {
    seenDepts.add(ac.department)
    departments.push({
      value: ac.department,
      label: `Current Dept: ${ac.department}`,
    })
  }
  for (const dept of IDSP_DEPARTMENTS) {
    if (!seenDepts.has(dept)) {
      seenDepts.add(dept)
      departments.push({ value: dept, label: dept })
    }
  }
  if (currentDepartment && !seenDepts.has(currentDepartment)) {
    departments.push({ value: currentDepartment, label: currentDepartment })
  }

  return { colleges, departments }
}

function getProgrammeStatusButtonClass(status: ProgrammeStatusChoice, isActive: boolean): string {
  if (isActive) {
    if (status === 'approved') {
      return 'border border-emerald-700 bg-emerald-700 text-white'
    }
    if (status === 'rejected') {
      return 'border border-red-600 bg-red-600 text-white'
    }
    return 'border border-edu-600 bg-edu-600 text-white'
  }
  if (status === 'rejected') {
    return 'border border-red-200 bg-white text-red-600 hover:bg-red-50'
  }
  return 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
}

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

function extractProgrammeWhatsApp(
  programmeType: 'exchange' | 'idsp' | 'training',
  formData: unknown,
): string | null {
  if (!formData || typeof formData !== 'object') return null
  const data = formData as Record<string, unknown>
  if (programmeType === 'exchange') {
    const student = data.student as Record<string, unknown> | undefined
    return typeof student?.whatsapp === 'string' && student.whatsapp.trim()
      ? student.whatsapp.trim()
      : null
  }
  if (programmeType === 'idsp') {
    const student = data.student as Record<string, unknown> | undefined
    return typeof student?.contactNo === 'string' && student.contactNo.trim()
      ? student.contactNo.trim()
      : null
  }
  const contact = data.contact as Record<string, unknown> | undefined
  if (typeof contact?.whatsapp === 'string' && contact.whatsapp.trim()) {
    return contact.whatsapp.trim()
  }
  if (typeof contact?.mobile === 'string' && contact.mobile.trim()) {
    return contact.mobile.trim()
  }
  return null
}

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

function getAdminAppInstitutionLabel(row: AdminAppRow): string {
  return (
    row.opportunities?.institutions?.name ??
    row.opportunities?.organization_name ??
    'Direct / External'
  )
}

function adminAppToSections(row: AdminAppRow): ExportSection[] {
  const portfolio = getAdminAppPortfolio(row)
  return [
    {
      heading: `${row.profiles?.full_name ?? 'Applicant'} — ${row.opportunities?.title ?? 'Opportunity'}`,
      fields: [
        { label: 'Applicant Name', value: row.profiles?.full_name ?? '—' },
        { label: 'Applicant Email', value: row.profiles?.email ?? '—' },
        { label: 'WhatsApp Number', value: row.profiles?.phone ?? '—' },
        { label: 'Opportunity', value: row.opportunities?.title ?? '—' },
        { label: 'Opportunity Type', value: row.opportunities?.opportunity_type ?? '—' },
        { label: 'Institution / Organization', value: getAdminAppInstitutionLabel(row) },
        { label: 'Status', value: row.status.replace('_', ' ') },
        { label: 'Submitted On', value: new Date(row.submitted_at).toLocaleString() },
      ],
    },
    ...unifiedCvToExportSections(portfolio),
  ]
}

function adminAppToExcelRow(row: AdminAppRow) {
  const portfolio = getAdminAppPortfolio(row)
  return {
    'Applicant Name': row.profiles?.full_name ?? '',
    Email: row.profiles?.email ?? '',
    Phone: row.profiles?.phone ?? '',
    'Vacancy / Job Title': row.opportunities?.title ?? '',
    'Opportunity Type': row.opportunities?.opportunity_type ?? '',
    'Institution / Organization': getAdminAppInstitutionLabel(row),
    Status: row.status.replace('_', ' '),
    'Submitted On': new Date(row.submitted_at).toLocaleString(),
    'DHIU ID': row.hudawiMeta?.dhiuId ?? '',
    'Graduation Year': row.hudawiMeta?.graduationYear ?? '',
    Verified: row.hudawiMeta?.verified ? 'Yes' : 'No',
    'UG Campus': portfolio?.ugCampus ?? '',
    'PG Department': portfolio?.pgDepartment ?? '',
    District: portfolio?.personal?.district ?? '',
    State: portfolio?.personal?.state ?? '',
  }
}

export function AdminApplicationsPage() {
  const [tab, setTab] = useState<'opportunities' | 'exchange' | 'idsp' | 'training'>('opportunities')
  const [items, setItems] = useState<AdminAppRow[]>([])
  const [progItems, setProgItems] = useState<ProgrammeAdminRow[]>([])
  const [trainingItems, setTrainingItems] = useState<TrainingAppRow[]>([])
  const [filter, setFilter] = useState<string>('all')
  const [opportunityFilter, setOpportunityFilter] = useState<string>('all')
  const [viewAllApplicants, setViewAllApplicants] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [draftStatuses, setDraftStatuses] = useState<Record<string, string>>({})
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({})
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
        'id,opportunity_id,applicant_id,status,submitted_at,opportunities(id,title,opportunity_type,organization_name,institutions(name)),profiles!applications_applicant_id_fkey(full_name,email,phone),application_documents(document_id,documents(id,original_filename,document_type))',
      )
      .order('submitted_at', { ascending: false })
      .limit(100)
      .then(async ({ data, error: fetchError }) => {
        if (fetchError) {
          setError(fetchError.message)
          setLoading(false)
          return
        }
        const rows = (data ?? []) as unknown as AdminAppRow[]
        setItems(rows)
        setLoading(false)

        const applicantIds = Array.from(new Set(rows.map((r) => r.applicant_id).filter(Boolean)))
        if (applicantIds.length > 0) {
          const [{ data: hudawiDocs }, { data: studentDocs }, { data: uploadedCvs }] = await Promise.all([
            client
              .from('hudawi_profiles')
              .select('user_id,dhiu_id,graduation_year,verification_status,unified_cv')
              .in('user_id', applicantIds),
            client
              .from('student_profiles')
              .select('user_id,dhiu_id,academic_year,verification_status,unified_cv')
              .in('user_id', applicantIds),
            client
              .from('documents')
              .select('id,owner_id,original_filename,document_type')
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
                  verified: h.verification_status === 'approved',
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
                  verified: s.verification_status === 'approved',
                },
              })
            }
          }
          const uploadedCvMap = new Map<
            string,
            { id: string; original_filename: string; document_type: string }
          >()
          for (const doc of uploadedCvs ?? []) {
            const ownerId = doc.owner_id as string
            if (!uploadedCvMap.has(ownerId)) {
              uploadedCvMap.set(ownerId, {
                id: doc.id as string,
                original_filename: doc.original_filename as string,
                document_type: doc.document_type as string,
              })
            }
          }
          setItems((prev) =>
            prev.map((r) => {
              const entry = cvMap.get(r.applicant_id)
              const fallbackCvDoc = uploadedCvMap.get(r.applicant_id) ?? null
              return {
                ...r,
                portfolio: entry?.cv ?? r.portfolio ?? null,
                hudawiMeta: entry?.meta ?? r.hudawiMeta,
                fallbackCvDoc,
              }
            }),
          )
        }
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
    setBusyId(id)
    setError('')
    setActionMessage('')
    const { error: upErr } = await supabase
      .from('programme_applications')
      .update(patch)
      .eq('id', id)
    if (upErr) {
      setError(upErr.message)
    } else {
      setProgItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
      if (patch.status) {
        setActionMessage(`Application updated to ${getStatusDisplayLabel(patch.status)}.`)
      }
    }
    setBusyId(null)
  }

  async function saveProgDecision(row: ProgrammeAdminRow) {
    const nextStatus = draftStatuses[row.id] ?? row.status
    const nextNote = (draftNotes[row.id] ?? row.internal_notes ?? '').trim()
    if (nextStatus === 'rejected' && !nextNote) {
      setError('Please write the reason for rejection before saving.')
      return
    }
    await updateProgField(row.id, {
      status: nextStatus,
      internal_notes: nextNote || null,
    })
  }

  async function updateTrainingField(id: string, patch: Partial<TrainingAppRow>) {
    if (!supabase) return
    setBusyId(id)
    setError('')
    setActionMessage('')
    const { error: upErr } = await supabase
      .from('training_programme_applications')
      .update(patch)
      .eq('id', id)
    if (upErr) {
      setError(upErr.message)
    } else {
      setTrainingItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
      if (patch.status) {
        setActionMessage(`Application updated to ${getStatusDisplayLabel(patch.status)}.`)
      }
    }
    setBusyId(null)
  }

  async function saveTrainingDecision(row: TrainingAppRow) {
    const nextStatus = draftStatuses[row.id] ?? row.status
    const nextNote = (draftNotes[row.id] ?? row.internal_notes ?? '').trim()
    if (nextStatus === 'rejected' && !nextNote) {
      setError('Please write the reason for rejection before saving.')
      return
    }
    await updateTrainingField(row.id, {
      status: nextStatus,
      internal_notes: nextNote || null,
    })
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

  const vacancyOptions = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string
        title: string
        institution: string
        opportunityType: string
        count: number
      }
    >()
    for (const item of items) {
      if (!item.opportunity_id) continue
      const existing = map.get(item.opportunity_id)
      if (existing) {
        existing.count += 1
      } else {
        map.set(item.opportunity_id, {
          id: item.opportunity_id,
          title: item.opportunities?.title ?? 'Opportunity',
          institution: getAdminAppInstitutionLabel(item),
          opportunityType: item.opportunities?.opportunity_type ?? 'opportunity',
          count: 1,
        })
      }
    }
    return Array.from(map.values())
  }, [items])

  const filteredVacancies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return vacancyOptions
    return vacancyOptions.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.institution.toLowerCase().includes(q) ||
        v.opportunityType.toLowerCase().includes(q),
    )
  }, [vacancyOptions, searchQuery])

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((i) => {
      if (filter !== 'all' && i.status !== filter) return false
      if (opportunityFilter !== 'all' && i.opportunity_id !== opportunityFilter) {
        return false
      }
      if (!q) return true
      return (
        (i.profiles?.full_name ?? '').toLowerCase().includes(q) ||
        (i.profiles?.email ?? '').toLowerCase().includes(q) ||
        (i.profiles?.phone ?? '').toLowerCase().includes(q) ||
        (i.opportunities?.title ?? '').toLowerCase().includes(q) ||
        getAdminAppInstitutionLabel(i).toLowerCase().includes(q)
      )
    })
  }, [filter, opportunityFilter, searchQuery, items])

  const selectedVacancyTitle =
    opportunityFilter === 'all'
      ? 'All Vacancies'
      : (vacancyOptions.find((v) => v.id === opportunityFilter)?.title ?? 'Selected Vacancy')

  function renderDecisionSection(
    id: string,
    currentStatus: string,
    currentNotes: string | null,
    onSave: () => Promise<void>,
  ) {
    const selectedStatus = draftStatuses[id] ?? currentStatus
    const noteValue = draftNotes[id] ?? currentNotes ?? ''
    const isBusy = busyId === id
    return (
      <div className="space-y-4 border-t border-slate-100 pt-4">
        <div>
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            UPDATE STATUS
          </p>
          <div className="flex flex-wrap gap-2">
            {PROGRAMME_STATUS_OPTIONS.map((opt) => {
              const isActive = selectedStatus === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setDraftStatuses((prev) => ({ ...prev, [id]: opt.value }))
                  }
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all disabled:opacity-60 ${getProgrammeStatusButtonClass(opt.value, isActive)}`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            REJECT REASON
          </span>{' '}
          <span className="text-[11px] font-normal text-slate-400">
            (required when rejecting, shown to the student)
          </span>
          <textarea
            rows={3}
            value={noteValue}
            disabled={isBusy}
            onChange={(e) =>
              setDraftNotes((prev) => ({ ...prev, [id]: e.target.value }))
            }
            placeholder="Write the reason for rejection"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-normal text-slate-700 placeholder:text-slate-400 focus:border-edu-600 focus:outline-none focus:ring-2 focus:ring-edu-500/15 disabled:opacity-60"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onSave()}
            className="rounded-xl bg-edu-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-edu-700 disabled:opacity-60"
          >
            {isBusy ? 'Saving…' : 'Save status'}
          </button>
        </div>
      </div>
    )
  }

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
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Applications Overview
          </h1>
        </div>

        {tab === 'opportunities' && visible.length > 0 && (
          <ExportButtons
            filename={
              opportunityFilter === 'all'
                ? 'dhiu-applications-report'
                : `dhiu-applicants-${selectedVacancyTitle}`
            }
            title="Applications Overview Report"
            subtitle={`Vacancy: ${selectedVacancyTitle} · Status: ${filter} (${visible.length} application(s))`}
            sections={() => visible.flatMap(adminAppToSections)}
            excelRows={() => visible.map(adminAppToExcelRow)}
            excelSheetName="Applicants"
          />
        )}
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        {(
          [
            ['opportunities', 'Opportunity', items.length],
            ['exchange', 'Exchange', exchangeItems.length],
            ['idsp', 'IDSEP', idspItems.length],
            ['training', 'Morocco Training', trainingItems.length],
          ] as const
        ).map(([key, label, count]) => {
          const active = tab === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-edu-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>{label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  active ? 'bg-white/25 text-white' : 'text-slate-500'
                }`}
              >
                {count}
              </span>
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
          <div className="space-y-4">
            {activeProgItems.map((row) => (
              <article
                key={row.id}
                className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-edu-50 font-display text-sm font-bold uppercase text-edu-600">
                      {row.applicant_name.slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          {row.applicant_name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getApplicationStatusBadgeClass(row.status)}`}
                        >
                          {getStatusDisplayLabel(row.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{row.applicant_email}</span>
                        <WhatsAppLink
                          number={extractProgrammeWhatsApp(row.programme_type, row.form_data)}
                        />
                        <span>{row.intake_label}</span>
                        <span>Applied {formatAppliedDate(row.created_at)}</span>
                        <span className="font-semibold text-edu-600">{row.reference_number}</span>
                      </p>
                    </div>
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
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      View full form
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
                      className="rounded-xl bg-edu-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-edu-700"
                    >
                      Download PDF
                    </button>
                  </div>
                </div>

                {renderDecisionSection(row.id, row.status, row.internal_notes, () =>
                  saveProgDecision(row),
                )}

                {row.programme_type === 'idsp' &&
                  (() => {
                    const { colleges, departments } = getIdspAllocationOptions(
                      row.form_data,
                      row.allocated_institution,
                      row.allocated_department,
                    )
                    return (
                      <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            HOST COLLEGE
                          </span>
                          <select
                            value={row.allocated_institution ?? ''}
                            disabled={busyId === row.id}
                            onChange={(e) =>
                              void updateProgField(row.id, {
                                allocated_institution: e.target.value || null,
                              })
                            }
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-normal text-slate-700 focus:border-edu-600 focus:outline-none focus:ring-2 focus:ring-edu-500/15 disabled:opacity-50"
                          >
                            <option value="">Select host college</option>
                            {colleges.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            DEPARTMENT
                          </span>
                          <select
                            value={row.allocated_department ?? ''}
                            disabled={busyId === row.id}
                            onChange={(e) =>
                              void updateProgField(row.id, {
                                allocated_department: e.target.value || null,
                              })
                            }
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-normal text-slate-700 focus:border-edu-600 focus:outline-none focus:ring-2 focus:ring-edu-500/15 disabled:opacity-50"
                          >
                            <option value="">Select department</option>
                            {departments.map((d) => (
                              <option key={d.value} value={d.value}>
                                {d.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    )
                  })()}

                <ProgrammeDocuments formData={row.form_data} />
              </article>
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
          <div className="space-y-4">
            {trainingItems.map((row) => (
              <article
                key={row.id}
                className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-edu-50 font-display text-sm font-bold uppercase text-edu-600">
                      {row.applicant_name.slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          {row.applicant_name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getApplicationStatusBadgeClass(row.status)}`}
                        >
                          {getStatusDisplayLabel(row.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{row.applicant_email}</span>
                        <WhatsAppLink number={extractProgrammeWhatsApp('training', row.form_data)} />
                        <span>
                          {row.dhiu_programme} · Intake {row.intake_year}
                        </span>
                        <span>Applied {formatAppliedDate(row.created_at)}</span>
                        <span className="font-semibold text-edu-600">{row.reference_number}</span>
                      </p>
                    </div>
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
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      View full form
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
                      className="rounded-xl bg-edu-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-edu-700"
                    >
                      Download PDF
                    </button>
                  </div>
                </div>

                {renderDecisionSection(row.id, row.status, row.internal_notes, () =>
                  saveTrainingDecision(row),
                )}

                <ProgrammeDocuments formData={row.form_data} />
              </article>
            ))}
          </div>
        )
      ) : (
        <>
          {opportunityFilter === 'all' && !viewAllApplicants ? (
            <>
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
                <label className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search opportunity title or institution..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-edu-600 focus:bg-white focus:outline-none"
                  />
                </label>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setViewAllApplicants(true)
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    View all applicants ({items.length})
                  </button>
                )}
              </div>

              {loading ? (
                <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
                  Loading opportunities…
                </div>
              ) : filteredVacancies.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  <FileText className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2">No opportunities with applications found.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredVacancies.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setOpportunityFilter(v.id)
                        setFilter('all')
                        setSearchQuery('')
                      }}
                      className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition-all hover:border-edu-300 hover:shadow-md"
                    >
                      <div>
                        <span className="inline-block rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-edu-700">
                          {v.opportunityType}
                        </span>
                        <h2 className="mt-2.5 font-display text-base font-bold text-slate-900">
                          {v.title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">{v.institution}</p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                        <span className="font-semibold text-slate-700">
                          {v.count} {v.count === 1 ? 'applicant' : 'applicants'}
                        </span>
                        <span className="font-semibold text-edu-600">
                          View applicants →
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edu-100 bg-edu-50/50 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOpportunityFilter('all')
                      setViewAllApplicants(false)
                      setFilter('all')
                      setSearchQuery('')
                    }}
                    className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    ← All Opportunities
                  </button>
                  <div>
                    <p className="font-display text-sm font-bold text-slate-900">
                      {selectedVacancyTitle}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Showing {visible.length} {visible.length === 1 ? 'applicant' : 'applicants'}
                    </p>
                  </div>
                </div>
                <select
                  aria-label="Filter by vacancy"
                  value={opportunityFilter}
                  onChange={(e) => {
                    const nextVal = e.target.value
                    setOpportunityFilter(nextVal)
                    if (nextVal === 'all') setViewAllApplicants(true)
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-edu-600 focus:outline-none sm:w-64"
                >
                  <option value="all">All Opportunities ({items.length})</option>
                  {vacancyOptions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} ({v.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center">
                <label className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search applicant name, email, or phone..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-edu-600 focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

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
                      {getAdminAppInstitutionLabel(row)}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900">
                    {row.profiles?.full_name ?? 'Applicant'}
                  </h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{row.profiles?.email ?? ''}</span>
                    {row.profiles?.phone && (
                      <>
                        <span>·</span>
                        <WhatsAppLink number={row.profiles.phone} />
                      </>
                    )}
                    <span>· Submitted {new Date(row.submitted_at).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="relative flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${getApplicationStatusBadgeClass(row.status)}`}
                  >
                    {row.status.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenuId((prev) => (prev === row.id ? null : row.id))
                    }
                    aria-label="Application actions"
                    aria-expanded={openMenuId === row.id}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {openMenuId === row.id && (
                    <div
                      className="absolute right-0 top-10 z-20 w-48 space-y-1 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-lg"
                      onMouseLeave={() => setOpenMenuId(null)}
                    >
                      {(() => {
                        const attachedDocs = (row.application_documents ?? [])
                          .map((ad) => ad.documents)
                          .filter((d): d is NonNullable<AdminAppDoc['documents']> => Boolean(d))
                        const docsToShow =
                          attachedDocs.length > 0
                            ? attachedDocs
                            : row.fallbackCvDoc
                              ? [row.fallbackCvDoc]
                              : []
                        return docsToShow.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null)
                              void openSignedDocument(doc.id)
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-edu-700 hover:bg-edu-50"
                            title={doc.original_filename}
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {doc.document_type === 'cv' ? 'Uploaded CV' : doc.original_filename}
                            </span>
                          </button>
                        ))
                      })()}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null)
                          const cv = getAdminAppPortfolio(row)
                          if (cv) {
                            downloadUnifiedCvPdf(cv, {
                              dhiuId: row.hudawiMeta?.dhiuId,
                              graduationYear: row.hudawiMeta?.graduationYear,
                              verified: row.hudawiMeta?.verified,
                            })
                          } else {
                            downloadPdfReport(
                              `application-${row.profiles?.full_name ?? row.id}`,
                              `Application — ${row.profiles?.full_name ?? 'Applicant'}`,
                              row.opportunities?.title ?? 'Opportunity',
                              adminAppToSections(row),
                            )
                          }
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileDown className="h-3.5 w-3.5 shrink-0 text-red-600" />
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null)
                          const cv = getAdminAppPortfolio(row)
                          if (cv) {
                            downloadUnifiedCvWord(cv, {
                              dhiuId: row.hudawiMeta?.dhiuId,
                              graduationYear: row.hudawiMeta?.graduationYear,
                              verified: row.hudawiMeta?.verified,
                            })
                          } else {
                            downloadWordReport(
                              `application-${row.profiles?.full_name ?? row.id}`,
                              `Application — ${row.profiles?.full_name ?? 'Applicant'}`,
                              row.opportunities?.title ?? 'Opportunity',
                              adminAppToSections(row),
                            )
                          }
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-edu-600" />
                        <span>Download Word</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null)
                          void downloadExcelReport(
                            `application-${row.profiles?.full_name ?? row.id}`,
                            'Applicant',
                            [adminAppToExcelRow(row)],
                          )
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>Download Excel</span>
                      </button>
                    </div>
                  )}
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
        </>
      )}
      <ProgrammeApplicationModal data={previewModal} onClose={() => setPreviewModal(null)} />
    </div>
  )
}
