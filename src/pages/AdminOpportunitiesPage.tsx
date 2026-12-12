import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, CheckCircle2, Clock, Plus, XCircle } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
import type { OpportunityStatus, OpportunityType } from '../types/opportunity'

interface AdminOpportunityRow {
  id: string
  title: string
  opportunity_type: OpportunityType
  location: string
  work_mode: string
  description: string
  status: OpportunityStatus
  review_notes: string | null
  created_at: string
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
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [selectedType, setSelectedType] = useState('job')
  const [applicationTemplate, setApplicationTemplate] = useState<'standard' | 'morocco_training'>('standard')
  const [editingItem, setEditingItem] = useState<AdminOpportunityRow | null>(null)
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
          'id,title,opportunity_type,location,work_mode,description,status,review_notes,created_at,institutions(name)',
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

    const { error: rpcError } = await supabase.rpc('admin_create_opportunity', {
      p_institution_id: String(form.get('institution_id') ?? ''),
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
      formEl.reset()
      await reload()
    }
    setCreating(false)
  }

  async function handleUpdateOpportunity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase || !editingItem) return
    const form = new FormData(e.currentTarget)
    const { error: upErr } = await supabase
      .from('opportunities')
      .update({
        title: String(form.get('title') ?? '').trim(),
        location: String(form.get('location') ?? '').trim(),
        description: String(form.get('description') ?? '').trim(),
        status: String(form.get('status') ?? editingItem.status),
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

  const visible =
    filter === 'all' ? items : items.filter((item) => item.status === filter)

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
          <p className="mt-1 text-sm text-slate-600">
            Review submitted opportunities or directly publish Jobs, Academic Exchange, DORA, and Internships.
          </p>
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
        <form
          onSubmit={handleCreateOpportunity}
          className="space-y-4 rounded-3xl border border-edu-100 bg-white p-6 shadow-xs"
        >
          <h2 className="font-display text-base font-bold text-slate-900">
            Add &amp; Publish Opportunity
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select name="institution_id" required className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm">
              <option value="">Select Approved Institution *</option>
              {approvedInsts.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
            <select
              name="opportunity_type"
              required
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm"
            >
              <option value="job">Job (Employment)</option>
              <option value="exchange">Academic Exchange Programme</option>
              <option value="dora">Training Programme</option>
              <option value="exchange">IDSP</option>
            </select>
            {selectedType === 'dora' && (
              <select
                value={applicationTemplate}
                onChange={(e) =>
                  setApplicationTemplate(e.target.value as 'standard' | 'morocco_training')
                }
                className="rounded-xl border border-edu-200 bg-edu-50/40 px-3.5 py-2 text-sm text-edu-900"
              >
                <option value="standard">Standard Application Form</option>
                <option value="morocco_training">Morocco Common Application (6-Section OGEA Form)</option>
              </select>
            )}
            <input name="title" required minLength={3} placeholder="Opportunity Title *" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
            <input name="category" required defaultValue="General" placeholder="Category (e.g. Islamic Education)" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
            <input name="location" required placeholder="Location *" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
            <select name="work_mode" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm">
              <option value="On-site">On-site</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Residential">Residential</option>
            </select>
            <input name="compensation" placeholder="Compensation / Stipend (optional)" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
            <input name="deadline" type="date" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
          </div>
          <textarea name="description" required minLength={10} rows={3} placeholder="Description *" className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
          <textarea name="requirements" rows={2} placeholder="Requirements (one per line, optional)" className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
          <div className="flex gap-2">
            <button type="submit" disabled={creating} className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50">
              {creating ? 'Publishing…' : 'Create & Publish'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
              Cancel
            </button>
          </div>
        </form>
      )}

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
                        {opp.institutions?.name ?? 'Institution'}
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
                    onClick={() => setEditingItem(opp)}
                    className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  {opp.status === 'published' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void review(opp.id, 'closed')}
                      className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Suspend / Close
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
    </div>
  )
}
