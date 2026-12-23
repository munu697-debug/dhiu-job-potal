import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Briefcase, CalendarPlus, CheckCircle2, Clock, Plus, RotateCcw, Search, Trash2, X, XCircle } from 'lucide-react'
import { ModernDatePicker } from '../components/common/ModernDatePicker'
import { supabase } from '../lib/supabase/client'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
import type { OpportunityStatus, OpportunityType } from '../types/opportunity'
import { ExchangeApplicationPage } from './ExchangeApplicationPage'
import { IdspApplicationPage } from './IdspApplicationPage'
import { TrainingProgrammeApplicationPage } from './TrainingProgrammeApplicationPage'
import {
  DEFAULT_EXCHANGE_CONFIG,
  DEFAULT_IDSP_CONFIG,
  DEFAULT_TRAINING_CONFIG,
  getTrainingProgrammes,
  IDSP_DEFAULT_SEMESTERS,
  loadProgrammeConfig,
  saveProgrammeConfig,
  type ExchangeFormConfig,
  type IdspFormConfig,
  type ProgrammeConfigRecord,
  type TrainingFormConfig,
} from '../data/programmeFormsData'

interface AdminOpportunityRow {
  id: string
  title: string
  opportunity_type: OpportunityType
  location: string
  work_mode: string
  description: string
  status: OpportunityStatus
  deadline: string | null
  review_notes: string | null
  created_at: string
  organization_name: string | null
  institutions: { name: string } | null
}

const TABS: (OpportunityStatus | 'all')[] = [
  'pending_review',
  'published',
  'rejected',
  'closed',
  'all',
]

export function AdminOpportunitiesPage() {
  const [items, setItems] = useState<AdminOpportunityRow[]>([])
  const [approvedInsts, setApprovedInsts] = useState<{ id: string; name: string }[]>([])
  const [filter, setFilter] = useState<OpportunityStatus | 'all'>('pending_review')
  const [typeFilter, setTypeFilter] = useState<OpportunityType | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedInstId, setSelectedInstId] = useState('')
  const [customOrgName, setCustomOrgName] = useState('')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const showAdd = searchParams.get('add') === '1'
  const rawCat = searchParams.get('type')
  const addCategory: 'job' | 'exchange' | 'idsp' | 'training' =
    rawCat === 'exchange' || rawCat === 'idsp' || rawCat === 'training' ? rawCat : 'job'

  function setShowAdd(next: boolean | ((prev: boolean) => boolean)) {
    const val = typeof next === 'function' ? next(showAdd) : next
    const params = new URLSearchParams(searchParams)
    if (val) {
      params.set('add', '1')
      if (!params.get('type')) params.set('type', addCategory)
    } else {
      params.delete('add')
      params.delete('type')
    }
    setSearchParams(params)
  }

  function setAddCategory(cat: 'job' | 'exchange' | 'idsp' | 'training') {
    const params = new URLSearchParams(searchParams)
    params.set('add', '1')
    params.set('type', cat)
    setSearchParams(params)
  }
  const [exchangeCfg, setExchangeCfg] = useState<ProgrammeConfigRecord<ExchangeFormConfig>>(
    DEFAULT_EXCHANGE_CONFIG,
  )
  const [newUni, setNewUni] = useState('')
  const [newInstitution, setNewInstitution] = useState('')
  const [newDepartment, setNewDepartment] = useState('')
  const [newQuestion, setNewQuestion] = useState('')
  const [newDocLabel, setNewDocLabel] = useState('')
  const [newIdspDocLabel, setNewIdspDocLabel] = useState('')
  const [newIdspSemester, setNewIdspSemester] = useState('')
  const [newTrainingDocLabels, setNewTrainingDocLabels] = useState<Record<string, string>>({})
  const [idspCfg, setIdspCfg] = useState<ProgrammeConfigRecord<IdspFormConfig>>(DEFAULT_IDSP_CONFIG)
  const [trainingCfg, setTrainingCfg] = useState<ProgrammeConfigRecord<TrainingFormConfig>>(
    DEFAULT_TRAINING_CONFIG,
  )
  const [savingCfg, setSavingCfg] = useState(false)
  const [previewFormType, setPreviewFormType] = useState<'exchange' | 'idsp' | 'training' | null>(
    null,
  )
  const [previewProgrammeId, setPreviewProgrammeId] = useState<string | undefined>(undefined)
  const [editingItem, setEditingItem] = useState<AdminOpportunityRow | null>(null)
  const [editDeadline, setEditDeadline] = useState('')
  const [createDeadline, setCreateDeadline] = useState('')
  const [dateModal, setDateModal] = useState<{
    item: AdminOpportunityRow
    mode: 'reopen' | 'extend'
  } | null>(null)
  const [newDeadline, setNewDeadline] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const [oppRes, instRes] = await Promise.all([
      supabase
        .from('opportunities')
        .select(
          'id,title,opportunity_type,location,work_mode,description,status,deadline,review_notes,created_at,organization_name,institutions(name)',
        )
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('institutions')
        .select('id,name')
        .eq('verification_status', 'approved')
        .order('name', { ascending: true }),
    ])

    if (oppRes.error) setError(oppRes.error.message)
    else setItems((oppRes.data ?? []) as unknown as AdminOpportunityRow[])
    setApprovedInsts((instRes.data ?? []) as { id: string; name: string }[])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!showAdd) return
    void loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG).then(setExchangeCfg)
    void loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG).then(setIdspCfg)
    void loadProgrammeConfig('training', DEFAULT_TRAINING_CONFIG).then(setTrainingCfg)
  }, [showAdd])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function review(
    id: string,
    decision: 'published' | 'rejected' | 'closed',
  ) {
    if (!supabase) return
    const note = (notes[id] ?? '').trim()
    if ((decision === 'rejected' || decision === 'closed') && !note) {
      setError('Enter a reason before rejecting or closing an opportunity.')
      return
    }
    setBusyId(id)
    setError('')
    setMessage('')
    const { error: rpcError } = await supabase.rpc('review_opportunity', {
      p_opportunity_id: id,
      p_decision: decision,
      p_review_notes: note || null,
    })
    if (rpcError) setError(rpcError.message)
    else {
      setMessage(`Opportunity marked as ${decision}.`)
      await reload()
    }
    setBusyId(null)
  }

  async function handleCreateOpportunity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase) return
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const deadlineVal = String(form.get('deadline') ?? '').trim()
    const reqs = String(form.get('requirements') ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)

    setCreating(true)
    setError('')
    setMessage('')

    const instId = String(form.get('institution_id') ?? '').trim()
    const orgName = String(form.get('organization_name') ?? '').trim()

    const { error: rpcError } = await supabase.rpc('admin_create_opportunity', {
      p_institution_id: instId || null,
      p_organization_name: instId ? null : orgName || null,
      p_opportunity_type: String(form.get('opportunity_type') ?? 'job'),
      p_category: String(form.get('category') ?? 'General'),
      p_title: String(form.get('title') ?? '').trim(),
      p_description: String(form.get('description') ?? '').trim(),
      p_location: String(form.get('location') ?? '').trim(),
      p_work_mode: String(form.get('work_mode') ?? 'On-site'),
      p_compensation: String(form.get('compensation') ?? '').trim() || null,
      p_requirements: reqs,
      p_deadline: deadlineVal ? new Date(`${deadlineVal}T23:59:59Z`).toISOString() : null,
    })

    if (rpcError) {
      setError(rpcError.message)
    } else {
      setMessage('Opportunity created and published.')
      setShowAdd(false)
      setFilter('published')
      setSelectedInstId('')
      setCustomOrgName('')
      formEl.reset()
      await reload()
    }
    setCreating(false)
  }

  async function handleUpdateOpportunity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !editingItem) return
    const form = new FormData(e.currentTarget)
    const nextStatus = String(form.get('status') ?? editingItem.status) as OpportunityStatus
    const deadlineVal = String(form.get('deadline') ?? '').trim()
    const { error: upErr } = await supabase
      .from('opportunities')
      .update({
        title: String(form.get('title') ?? '').trim(),
        location: String(form.get('location') ?? '').trim(),
        description: String(form.get('description') ?? '').trim(),
        status: nextStatus,
        deadline: deadlineVal ? `${deadlineVal}T23:59:59Z` : null,
        closed_at: nextStatus === 'published' ? null : undefined,
        published_at: nextStatus === 'published' ? new Date().toISOString() : undefined,
      })
      .eq('id', editingItem.id)

    if (upErr) {
      setError(upErr.message)
    } else {
      setMessage('Opportunity updated.')
      setEditingItem(null)
      await reload()
    }
  }

  function openDateModal(item: AdminOpportunityRow, mode: 'reopen' | 'extend') {
    setDateModal({ item, mode })
    setNewDeadline(item.deadline ? item.deadline.slice(0, 10) : '')
    setError('')
    setMessage('')
  }

  async function handleReopenOrExtend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !dateModal) return
    const { item, mode } = dateModal
    if (mode === 'extend' && !newDeadline) {
      setError('Please select a new deadline date.')
      return
    }
    setBusyId(item.id)
    setError('')
    setMessage('')

    const deadlineIso = newDeadline ? `${newDeadline}T23:59:59Z` : item.deadline
    const { error: upErr } = await supabase
      .from('opportunities')
      .update({
        status: mode === 'reopen' ? 'published' : item.status,
        closed_at: mode === 'reopen' ? null : undefined,
        published_at: mode === 'reopen' ? new Date().toISOString() : undefined,
        deadline: deadlineIso,
      })
      .eq('id', item.id)

    if (upErr) {
      setError(upErr.message)
    } else {
      setMessage(
        mode === 'reopen'
          ? 'Opportunity reopened and published.'
          : 'Opportunity deadline updated.',
      )
      setDateModal(null)
      await reload()
    }
    setBusyId(null)
  }

  const q = searchQuery.trim().toLowerCase()
  const visible = items.filter((item) => {
    if (filter !== 'all' && item.status !== filter) return false
    if (typeFilter !== 'all' && item.opportunity_type !== typeFilter) return false
    if (!q) return true
    const instLabel = (item.institutions?.name ?? item.organization_name ?? '').toLowerCase()
    return (
      item.title.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q) ||
      instLabel.includes(q)
    )
  })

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
            Opportunity Approval &amp; Moderation
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Opportunity
        </button>
      </div>

      {showAdd && (
        <div className="space-y-5 rounded-3xl border border-edu-100 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Add Opportunity / Configure Programme Form
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['job', 'Job (Employment)'],
                  ['exchange', 'Academic Exchange'],
                  ['idsp', 'IDSEP'],
                  ['training', 'Training Programme'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAddCategory(key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    addCategory === key
                      ? 'bg-edu-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {addCategory === 'job' && (
            <form onSubmit={handleCreateOpportunity} className="space-y-4">
              <input type="hidden" name="opportunity_type" value="job" />
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  name="institution_id"
                  value={selectedInstId}
                  onChange={(e) => setSelectedInstId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm"
                >
                  <option value="">No Institution / External Organization</option>
                  {approvedInsts.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
                {!selectedInstId && (
                  <input
                    name="organization_name"
                    value={customOrgName}
                    onChange={(e) => setCustomOrgName(e.target.value)}
                    placeholder="Organization / Employer Name (optional)"
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                )}
                <input name="title" required minLength={3} placeholder="Job Title *" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <input name="category" required defaultValue="General" placeholder="Category (e.g. Islamic Education)" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <input name="location" required placeholder="Location *" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <select name="work_mode" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm">
                  <option value="On-site">On-site</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Residential">Residential</option>
                </select>
                <input name="compensation" placeholder="Compensation / Stipend (optional)" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <ModernDatePicker
                  name="deadline"
                  value={createDeadline}
                  onChange={setCreateDeadline}
                  placeholder="Deadline (optional)"
                  showPresets
                />
              </div>
              <textarea name="description" required minLength={10} rows={3} placeholder="Description *" className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
              <textarea name="requirements" rows={2} placeholder="Requirements (one per line, optional)" className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
              <div className="flex gap-2">
                <button type="submit" disabled={creating} className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50">
                  {creating ? 'Publishing…' : 'Create & Publish Job'}
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                  Cancel
                </button>
              </div>
            </form>
          )}

          {addCategory === 'exchange' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Configure the <strong>Student Exchange Programme Application Form</strong> (`/exchange/apply`) for UG &amp; PG students.
                </p>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={exchangeCfg.is_open}
                    onChange={(e) => setExchangeCfg((p) => ({ ...p, is_open: e.target.checked }))}
                  />
                  Accepting Applications
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Intake / Academic Term
                  <input
                    value={exchangeCfg.config.intakeTerm}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, intakeTerm: e.target.value } }))
                    }
                    placeholder="Intake / Academic Term"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Programme Duration
                  <input
                    value={exchangeCfg.config.duration}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, duration: e.target.value } }))
                    }
                    placeholder="Programme Duration"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Application Deadline
                  <input
                    value={exchangeCfg.config.deadline}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, deadline: e.target.value } }))
                    }
                    placeholder="Application Deadline (e.g. 30 Sep 2027)"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Eligibility Conditions
                  <input
                    value={exchangeCfg.config.eligibilityNote}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, eligibilityNote: e.target.value } }))
                    }
                    placeholder="Eligibility Conditions"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Form Price / Fee (₹)
                  <input
                    value={exchangeCfg.config.feeAmount ?? ''}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, feeAmount: e.target.value } }))
                    }
                    placeholder="e.g. 500 (leave blank if free)"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  UPI Number / ID
                  <input
                    value={exchangeCfg.config.upiId ?? ''}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, upiId: e.target.value } }))
                    }
                    placeholder="e.g. ogea@upi or 9876543210@ybl"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={exchangeCfg.config.showPaymentUpload ?? true}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({
                        ...p,
                        config: { ...p.config, showPaymentUpload: e.target.checked },
                      }))
                    }
                  />
                  Show Payment Receipt Upload Document Section
                </label>
                <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                  Academic Exchange Circular
                  <textarea
                    rows={3}
                    value={exchangeCfg.config.circularText ?? ''}
                    onChange={(e) =>
                      setExchangeCfg((p) => ({ ...p, config: { ...p.config, circularText: e.target.value } }))
                    }
                    placeholder="Enter the circular / guidelines text for students to read in the Academic Exchange form..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">Partner Universities</p>
                <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search job title, location, or institution..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-edu-600 focus:bg-white focus:outline-none"
          />
        </label>
        <select
          aria-label="Filter by opportunity type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as OpportunityType | 'all')}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-edu-600 focus:outline-none sm:w-52"
        >
          <option value="all">All Types</option>
          <option value="job">Job</option>
          <option value="dora">Dora / Training</option>
          <option value="exchange">Exchange</option>
          <option value="internship">Internship</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
                  {exchangeCfg.config.universities.map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200"
                    >
                      {u}
                      <button
                        type="button"
                        onClick={() =>
                          setExchangeCfg((p) => ({
                            ...p,
                            config: {
                              ...p.config,
                              universities: p.config.universities.filter((x) => x !== u),
                            },
                          }))
                        }
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newUni}
                    onChange={(e) => setNewUni(e.target.value)}
                    placeholder="Add university name (e.g. Al-Azhar University, Egypt)"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newUni.trim()) return
                      setExchangeCfg((p) => ({
                        ...p,
                        config: { ...p.config, universities: [...p.config.universities, newUni.trim()] },
                      }))
                      setNewUni('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add University
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">Custom Additional Questions</p>
                {exchangeCfg.config.customQuestions.map((q) => (
                  <div key={q.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                    <span>{q.prompt}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setExchangeCfg((p) => ({
                          ...p,
                          config: {
                            ...p.config,
                            customQuestions: p.config.customQuestions.filter((x) => x.id !== q.id),
                          },
                        }))
                      }
                      className="text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    placeholder="Add extra question for applicants..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newQuestion.trim()) return
                      setExchangeCfg((p) => ({
                        ...p,
                        config: {
                          ...p.config,
                          customQuestions: [
                            ...p.config.customQuestions,
                            { id: crypto.randomUUID(), prompt: newQuestion.trim(), required: true },
                          ],
                        },
                      }))
                      setNewQuestion('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add Question
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">
                  Custom Required Document Uploads
                </p>
                {(exchangeCfg.config.customDocuments ?? []).map((docItem) => (
                  <div key={docItem.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                    <span>
                      {docItem.label} <span className="text-slate-400">({docItem.hint})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExchangeCfg((p) => ({
                          ...p,
                          config: {
                            ...p.config,
                            customDocuments: (p.config.customDocuments ?? []).filter(
                              (x) => x.id !== docItem.id,
                            ),
                          },
                        }))
                      }
                      className="text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    value={newDocLabel}
                    onChange={(e) => setNewDocLabel(e.target.value)}
                    placeholder="Add extra required document (e.g. Passport Copy)..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newDocLabel.trim()) return
                      setExchangeCfg((p) => ({
                        ...p,
                        config: {
                          ...p.config,
                          customDocuments: [
                            ...(p.config.customDocuments ?? []),
                            {
                              id: crypto.randomUUID(),
                              label: newDocLabel.trim(),
                              hint: 'PDF/Image, max 9 MB',
                              required: true,
                            },
                          ],
                        },
                      }))
                      setNewDocLabel('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add Document
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">
                  Eligible Institutions ({exchangeCfg.config.institutions.length})
                </p>
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {exchangeCfg.config.institutions.map((inst) => (
                    <span
                      key={inst}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] text-slate-700 ring-1 ring-slate-200"
                    >
                      {inst}
                      <button
                        type="button"
                        onClick={() =>
                          setExchangeCfg((p) => ({
                            ...p,
                            config: {
                              ...p.config,
                              institutions: p.config.institutions.filter((x) => x !== inst),
                            },
                          }))
                        }
                        className="text-red-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newInstitution}
                    onChange={(e) => setNewInstitution(e.target.value)}
                    placeholder="Add institution / college..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newInstitution.trim()) return
                      setExchangeCfg((p) => ({
                        ...p,
                        config: {
                          ...p.config,
                          institutions: [...p.config.institutions, newInstitution.trim()],
                        },
                      }))
                      setNewInstitution('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add Institution
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">
                  Academic Programmes / Departments ({exchangeCfg.config.departments.length})
                </p>
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {exchangeCfg.config.departments.map((dept) => (
                    <span
                      key={dept}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] text-slate-700 ring-1 ring-slate-200"
                    >
                      {dept}
                      <button
                        type="button"
                        onClick={() =>
                          setExchangeCfg((p) => ({
                            ...p,
                            config: {
                              ...p.config,
                              departments: p.config.departments.filter((x) => x !== dept),
                            },
                          }))
                        }
                        className="text-red-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    placeholder="Add programme / department..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newDepartment.trim()) return
                      setExchangeCfg((p) => ({
                        ...p,
                        config: {
                          ...p.config,
                          departments: [...p.config.departments, newDepartment.trim()],
                        },
                      }))
                      setNewDepartment('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add Department
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search job title, location, or institution..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-edu-600 focus:bg-white focus:outline-none"
          />
        </label>
        <select
          aria-label="Filter by opportunity type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as OpportunityType | 'all')}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-edu-600 focus:outline-none sm:w-52"
        >
          <option value="all">All Types</option>
          <option value="job">Job</option>
          <option value="dora">Dora / Training</option>
          <option value="exchange">Exchange</option>
          <option value="internship">Internship</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingCfg}
                  onClick={async () => {
                    setSavingCfg(true)
                    const err = await saveProgrammeConfig('exchange', exchangeCfg)
                    if (err) setError(err)
                    else setMessage('Academic Exchange Programme configuration saved.')
                    setSavingCfg(false)
                  }}
                  className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                >
                  {savingCfg ? 'Saving…' : 'Save Exchange Form Settings'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFormType('exchange')}
                  className="rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                >
                  Preview Form
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                  Close
                </button>
              </div>
            </div>
          )}

          {addCategory === 'idsp' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Configure the <strong>IDSEP Application Form</strong> (`/idsp/apply`) for UG students (38 campuses, 6 departments).
                </p>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={idspCfg.is_open}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, is_open: e.target.checked }))}
                  />
                  IDSEP Open for Applications
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Application Cycle / Intake
                  <input
                    value={idspCfg.config.cycle}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, cycle: e.target.value } }))}
                    placeholder="Application Cycle / Intake"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Opening Date
                  <input
                    value={idspCfg.config.openingDate}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, openingDate: e.target.value } }))}
                    placeholder="Opening Date"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Closing Date &amp; Time
                  <input
                    value={idspCfg.config.closingDate}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, closingDate: e.target.value } }))}
                    placeholder="Closing Date & Time"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Form Price / Fee (₹)
                  <input
                    value={idspCfg.config.feeAmount ?? ''}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, feeAmount: e.target.value } }))}
                    placeholder="e.g. 200 (leave blank if free)"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  UPI Number / ID
                  <input
                    value={idspCfg.config.upiId ?? ''}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, upiId: e.target.value } }))}
                    placeholder="e.g. ogea@upi or 9876543210@ybl"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={idspCfg.config.showPaymentUpload ?? true}
                    onChange={(e) =>
                      setIdspCfg((p) => ({
                        ...p,
                        config: { ...p.config, showPaymentUpload: e.target.checked },
                      }))
                    }
                  />
                  Show Payment Receipt Upload Document Section
                </label>
                <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                  IDSEP Circular
                  <textarea
                    rows={3}
                    value={idspCfg.config.circularText ?? ''}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, circularText: e.target.value } }))}
                    placeholder="Enter the IDSEP circular text for students to read when applying..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  DH UG Department List URL
                  <input
                    value={idspCfg.config.departmentListUrl}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, departmentListUrl: e.target.value } }))}
                    placeholder="DH UG Department List URL"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Closed Message
                  <input
                    value={idspCfg.config.closedMessage}
                    onChange={(e) => setIdspCfg((p) => ({ ...p, config: { ...p.config, closedMessage: e.target.value } }))}
                    placeholder="Message when closed"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                  />
                </label>
              </div>
              <div className="space-y-2.5 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">
                  Current Semester Options (Section 3)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(idspCfg.config.semesters && idspCfg.config.semesters.length > 0
                    ? idspCfg.config.semesters
                    : IDSP_DEFAULT_SEMESTERS
                  ).map((sem, _, list) => (
                    <span
                      key={sem}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"
                    >
                      {sem}
                      {list.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setIdspCfg((p) => ({
                              ...p,
                              config: {
                                ...p.config,
                                semesters: list.filter((item) => item !== sem),
                              },
                            }))
                          }
                          aria-label={`Remove ${sem}`}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newIdspSemester}
                    onChange={(e) => setNewIdspSemester(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        const val = newIdspSemester.trim()
                        if (!val) return
                        const current =
                          idspCfg.config.semesters && idspCfg.config.semesters.length > 0
                            ? idspCfg.config.semesters
                            : IDSP_DEFAULT_SEMESTERS
                        if (!current.some((s) => s.toLowerCase() === val.toLowerCase())) {
                          setIdspCfg((p) => ({
                            ...p,
                            config: { ...p.config, semesters: [...current, val] },
                          }))
                        }
                        setNewIdspSemester('')
                      }
                    }}
                    placeholder="Add semester option (e.g. 1st Semester, 3rd Semester)..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newIdspSemester.trim()
                      if (!val) return
                      const current =
                        idspCfg.config.semesters && idspCfg.config.semesters.length > 0
                          ? idspCfg.config.semesters
                          : IDSP_DEFAULT_SEMESTERS
                      if (!current.some((s) => s.toLowerCase() === val.toLowerCase())) {
                        setIdspCfg((p) => ({
                          ...p,
                          config: { ...p.config, semesters: [...current, val] },
                        }))
                      }
                      setNewIdspSemester('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add Semester
                  </button>
                </div>
              </div>
              <div className="space-y-3 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-800">
                  IDSEP Upload Sections Configuration (Section 3 &amp; Section 5)
                </p>
                <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(idspCfg.config.requirePrevYearMarklist)}
                      onChange={(e) =>
                        setIdspCfg((p) => ({
                          ...p,
                          config: { ...p.config, requirePrevYearMarklist: e.target.checked },
                        }))
                      }
                    />
                    Section 3: Previous Year Mark List (Required)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(idspCfg.config.requirePrevSemMarklist)}
                      onChange={(e) =>
                        setIdspCfg((p) => ({
                          ...p,
                          config: { ...p.config, requirePrevSemMarklist: e.target.checked },
                        }))
                      }
                    />
                    Section 3: Previous Semester Mark List (Required)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(idspCfg.config.requireNoc)}
                      onChange={(e) =>
                        setIdspCfg((p) => ({
                          ...p,
                          config: { ...p.config, requireNoc: e.target.checked },
                        }))
                      }
                    />
                    Section 5: No Objection Certificate / NOC (Required)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(idspCfg.config.requireLastSemMarklist)}
                      onChange={(e) =>
                        setIdspCfg((p) => ({
                          ...p,
                          config: { ...p.config, requireLastSemMarklist: e.target.checked },
                        }))
                      }
                    />
                    Section 5: Last Semester Marklist (Required)
                  </label>
                </div>

                {(idspCfg.config.customDocuments ?? []).map((docItem) => (
                  <div key={docItem.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                    <span>
                      {docItem.label} <span className="text-slate-400">({docItem.hint})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setIdspCfg((p) => ({
                          ...p,
                          config: {
                            ...p.config,
                            customDocuments: (p.config.customDocuments ?? []).filter(
                              (x) => x.id !== docItem.id,
                            ),
                          },
                        }))
                      }
                      className="text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    value={newIdspDocLabel}
                    onChange={(e) => setNewIdspDocLabel(e.target.value)}
                    placeholder="Add extra Section 5 document upload (e.g. Bonafide Certificate)..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newIdspDocLabel.trim()) return
                      setIdspCfg((p) => ({
                        ...p,
                        config: {
                          ...p.config,
                          customDocuments: [
                            ...(p.config.customDocuments ?? []),
                            {
                              id: crypto.randomUUID(),
                              label: newIdspDocLabel.trim(),
                              hint: 'PDF, max 9 MB',
                              required: true,
                              pdfOnly: true,
                            },
                          ],
                        },
                      }))
                      setNewIdspDocLabel('')
                    }}
                    className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Add Document
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={savingCfg}
                  onClick={async () => {
                    setSavingCfg(true)
                    const err = await saveProgrammeConfig('idsp', idspCfg)
                    if (err) setError(err)
                    else setMessage('IDSEP configuration saved.')
                    setSavingCfg(false)
                  }}
                  className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                >
                  {savingCfg ? 'Saving…' : 'Save IDSEP Settings'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFormType('idsp')}
                  className="rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                >
                  Preview Form
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                  Close
                </button>
              </div>
            </div>
          )}

          {addCategory === 'training' && (() => {
            const list = getTrainingProgrammes(trainingCfg)
            const updateItem = (
              id: string,
              patch: Partial<(typeof list)[number]>,
            ) => {
              const nextList = list.map((p) => (p.id === id ? { ...p, ...patch } : p))
              const first = nextList[0]
              setTrainingCfg((prev) => ({
                ...prev,
                is_open: first ? first.isOpen : prev.is_open,
                config: {
                  ...prev.config,
                  title: first ? first.title : prev.config.title,
                  instructions: first ? first.instructions : prev.config.instructions,
                  intakeYear: first ? first.intakeYear : prev.config.intakeYear,
                  maxBatch: first ? first.maxBatch : prev.config.maxBatch,
                  programmes: nextList,
                },
              }))
            }
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">
                    Manage <strong>Training Programmes</strong> (Common Application with Intake Year, Max Batch, Name &amp; Instructions).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const nextList = [
                        ...list,
                        {
                          id: `tp-${crypto.randomUUID().slice(0, 6)}`,
                          title: 'New Training Programme',
                          instructions:
                            'Complete all mandatory fields carefully. Information submitted may be verified by OGEA.',
                          intakeYear: 2027,
                          maxBatch: 30,
                          isOpen: true,
                        },
                      ]
                      setTrainingCfg((prev) => ({
                        ...prev,
                        config: { ...prev.config, programmes: nextList },
                      }))
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Training Programme
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {list.map((prog, idx) => (
                    <div
                      key={prog.id}
                      className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-edu-700">
                          Programme #{idx + 1}
                        </span>
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={prog.isOpen}
                              onChange={(e) => updateItem(prog.id, { isOpen: e.target.checked })}
                            />
                            Open
                          </label>
                          {list.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = list.filter((x) => x.id !== prog.id)
                                setTrainingCfg((prev) => ({
                                  ...prev,
                                  config: { ...prev.config, programmes: nextList },
                                }))
                              }}
                              className="text-xs font-semibold text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <label className="block text-xs font-semibold text-slate-700">
                        Programme Name *
                        <input
                          value={prog.title}
                          onChange={(e) => updateItem(prog.id, { title: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                        />
                      </label>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-xs font-semibold text-slate-700">
                          Intake Year
                          <input
                            type="number"
                            value={prog.intakeYear}
                            onChange={(e) =>
                              updateItem(prog.id, { intakeYear: Number(e.target.value) || 2027 })
                            }
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-700">
                          Max Batch (1 – {prog.maxBatch})
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={prog.maxBatch}
                            onChange={(e) =>
                              updateItem(prog.id, { maxBatch: Number(e.target.value) || 30 })
                            }
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                          />
                        </label>
                      </div>

                      <label className="block text-xs font-semibold text-slate-700">
                        Instructions
                        <textarea
                          rows={2}
                          value={prog.instructions}
                          onChange={(e) => updateItem(prog.id, { instructions: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-normal"
                        />
                      </label>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-xs font-semibold text-slate-700">
                          Form Price / Fee (₹)
                          <input
                            value={prog.feeAmount ?? ''}
                            onChange={(e) => updateItem(prog.id, { feeAmount: e.target.value })}
                            placeholder="e.g. 500"
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-700">
                          UPI Number / ID
                          <input
                            value={prog.upiId ?? ''}
                            onChange={(e) => updateItem(prog.id, { upiId: e.target.value })}
                            placeholder="e.g. ogea@upi"
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                          />
                        </label>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={prog.showPaymentUpload ?? true}
                          onChange={(e) =>
                            updateItem(prog.id, { showPaymentUpload: e.target.checked })
                          }
                        />
                        Show Payment Receipt Upload Document Section
                      </label>

                      <label className="block text-xs font-semibold text-slate-700">
                        Programme Circular
                        <textarea
                          rows={3}
                          value={prog.circularText ?? ''}
                          onChange={(e) => updateItem(prog.id, { circularText: e.target.value })}
                          placeholder="Enter circular details for applicants to read..."
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-normal"
                        />
                      </label>

                      <div className="space-y-1.5 rounded-xl bg-white p-3">
                        <p className="text-[11px] font-bold text-slate-700">
                          Extra PDF / Document Uploads
                        </p>
                        {(prog.customDocuments ?? []).map((docItem) => (
                          <div key={docItem.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span>{docItem.label}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(prog.id, {
                                  customDocuments: (prog.customDocuments ?? []).filter(
                                    (x) => x.id !== docItem.id,
                                  ),
                                })
                              }
                              className="text-red-500 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <div className="flex gap-1.5">
                          <input
                            value={newTrainingDocLabels[prog.id] ?? ''}
                            onChange={(e) =>
                              setNewTrainingDocLabels((p) => ({ ...p, [prog.id]: e.target.value }))
                            }
                            placeholder="Add PDF upload field (e.g. Recommendation PDF)..."
                            className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const lbl = (newTrainingDocLabels[prog.id] ?? '').trim()
                              if (!lbl) return
                              updateItem(prog.id, {
                                customDocuments: [
                                  ...(prog.customDocuments ?? []),
                                  {
                                    id: crypto.randomUUID(),
                                    label: lbl,
                                    hint: 'PDF, max 9 MB',
                                    required: true,
                                    pdfOnly: true,
                                  },
                                ],
                              })
                              setNewTrainingDocLabels((p) => ({ ...p, [prog.id]: '' }))
                            }}
                            className="rounded-full bg-edu-600 px-3 py-1 text-[11px] font-semibold text-white"
                          >
                            Add PDF
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPreviewProgrammeId(prog.id)
                          setPreviewFormType('training')
                        }}
                        className="rounded-full border border-edu-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-50"
                      >
                        Preview Form
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingCfg}
                    onClick={async () => {
                      setSavingCfg(true)
                      const err = await saveProgrammeConfig('training', trainingCfg)
                      if (err) setError(err)
                      else setMessage('Training Programme configuration saved.')
                      setSavingCfg(false)
                    }}
                    className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                  >
                    {savingCfg ? 'Saving…' : 'Save Training Programme Settings'}
                  </button>
                  <button type="button" onClick={() => setShowAdd(false)} className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                    Close
                  </button>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search job title, location, or institution..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-edu-600 focus:bg-white focus:outline-none"
          />
        </label>
        <select
          aria-label="Filter by opportunity type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as OpportunityType | 'all')}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-edu-600 focus:outline-none sm:w-52"
        >
          <option value="all">All Types</option>
          <option value="job">Job</option>
          <option value="dora">Dora / Training</option>
          <option value="exchange">Exchange</option>
          <option value="internship">Internship</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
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
      {message && (
        <p role="status" className="rounded-2xl bg-edu-50 p-4 text-sm text-edu-800">
          {message}
        </p>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading opportunities…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No opportunities in this queue.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((opp) => (
            <article
              key={opp.id}
              className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-edu-50 text-edu-600">
                    <Briefcase className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold text-edu-700">
                        {OPPORTUNITY_TYPE_LABELS[opp.opportunity_type]}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {opp.institutions?.name ?? opp.organization_name ?? 'Direct / External'}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                      {opp.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {opp.location} · {opp.work_mode}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                  {opp.status === 'published' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : opp.status === 'pending_review' ? (
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  {opp.status.replace('_', ' ')}
                </span>
              </div>

              <p className="mt-3 line-clamp-3 text-sm text-slate-600">
                {opp.description}
              </p>

              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Review Note (required for Reject or Close)
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={notes[opp.id] ?? ''}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [opp.id]: e.target.value }))
                    }
                    placeholder="Reason for rejection/closing, or optional approval note..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal focus:border-edu-600 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap gap-2.5">
                  {opp.status !== 'published' && opp.status !== 'closed' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void review(opp.id, 'published')}
                      className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                    >
                      Approve &amp; Publish
                    </button>
                  )}
                  {opp.status === 'pending_review' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void review(opp.id, 'rejected')}
                      className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(opp)
                      setEditDeadline(opp.deadline ? opp.deadline.slice(0, 10) : '')
                    }}
                    className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  {opp.status === 'published' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => openDateModal(opp, 'extend')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100 disabled:opacity-50"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Extend Date
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void review(opp.id, 'closed')}
                        className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Suspend / Close
                      </button>
                    </>
                  )}
                  {(opp.status === 'closed' || opp.status === 'expired') && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => openDateModal(opp, 'reopen')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen / Extend Date
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleUpdateOpportunity}
            className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">
              Edit Opportunity
            </h2>
            <label className="block text-xs font-semibold text-slate-700">
              Title *
              <input
                name="title"
                required
                defaultValue={editingItem.title}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Location *
                <input
                  name="location"
                  required
                  defaultValue={editingItem.location}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Status
                <select
                  name="status"
                  defaultValue={editingItem.status}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-normal"
                >
                  <option value="published">Published</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                </select>
              </label>
            </div>
            <div className="block text-xs font-semibold text-slate-700">
              <span>Deadline</span>
              <ModernDatePicker
                name="deadline"
                value={editDeadline}
                onChange={setEditDeadline}
                placeholder="Select deadline date"
                showPresets
                className="mt-1.5"
              />
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Description *
              <textarea
                name="description"
                required
                rows={3}
                defaultValue={editingItem.description}
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {dateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {dateModal.mode === 'reopen'
                  ? 'Reopen Opportunity'
                  : 'Extend Application Deadline'}
              </h2>
              <button
                type="button"
                onClick={() => setDateModal(null)}
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleReopenOrExtend(e)} className="mt-4 space-y-4">
              <p className="text-xs text-slate-600">
                {dateModal.mode === 'reopen'
                  ? `Reopening "${dateModal.item.title}" will publish it again. You can also set or extend the deadline below.`
                  : `Set a new application deadline for "${dateModal.item.title}".`}
              </p>

              <div className="block text-xs font-semibold text-slate-700">
                <span>
                  {dateModal.mode === 'reopen' ? 'New Deadline (optional)' : 'New Deadline *'}
                </span>
                <ModernDatePicker
                  value={newDeadline}
                  onChange={setNewDeadline}
                  required={dateModal.mode === 'extend'}
                  placeholder="Select deadline date"
                  showPresets
                  className="mt-1.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDateModal(null)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId !== null}
                  className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-edu-700 disabled:opacity-50"
                >
                  {busyId === dateModal.item.id
                    ? 'Saving…'
                    : dateModal.mode === 'reopen'
                      ? 'Reopen Opportunity'
                      : 'Update Deadline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {previewFormType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {previewFormType === 'exchange'
                  ? 'Preview: Academic Exchange Programme Form'
                  : previewFormType === 'idsp'
                    ? 'Preview: IDSEP Application Form'
                    : 'Preview: One-Year Training Programme Form'}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewFormType(null)}
                className="rounded-full bg-white p-2 text-slate-500 shadow-2xs hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {previewFormType === 'exchange' && <ExchangeApplicationPage />}
            {previewFormType === 'idsp' && <IdspApplicationPage previewMode />}
            {previewFormType === 'training' && (
              <TrainingProgrammeApplicationPage programmeId={previewProgrammeId} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
