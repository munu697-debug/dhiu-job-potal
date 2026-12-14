import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Edit3, Lock, Plus, RotateCcw, X, XCircle } from 'lucide-react'
import { ModernDatePicker } from '../components/common/ModernDatePicker'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
import type { OpportunityStatus, OpportunityType } from '../types/opportunity'

interface OwnOpportunity {
  id: string
  slug: string
  title: string
  opportunity_type: OpportunityType
  location: string
  status: OpportunityStatus
  deadline: string | null
  review_notes: string | null
  created_at: string
}

const STATUS_STYLE: Record<OpportunityStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  pending_review: 'bg-amber-50 text-amber-800',
  published: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
  closed: 'bg-slate-200 text-slate-600',
  expired: 'bg-slate-200 text-slate-600',
}

export function InstitutionOpportunitiesPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [instStatus, setInstStatus] = useState<string | null>(null)
  const [items, setItems] = useState<OwnOpportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [dateModal, setDateModal] = useState<{
    item: OwnOpportunity
    mode: 'reopen' | 'extend'
  } | null>(null)
  const [newDeadline, setNewDeadline] = useState('')

  const reload = useCallback(async () => {
    if (!supabase || !userId) return
    setLoading(true)
    setError('')

    const { data: membership } = await supabase
      .from('institution_members')
      .select('institution_id, institutions(verification_status)')
      .eq('user_id', userId)
      .maybeSingle()

    if (!membership?.institution_id) {
      setInstStatus(null)
      setItems([])
      setLoading(false)
      return
    }

    const instRel = membership.institutions as unknown as {
      verification_status: string
    } | null
    setInstStatus(instRel?.verification_status ?? null)

    const { data, error: fetchError } = await supabase
      .from('opportunities')
      .select('id,slug,title,opportunity_type,location,status,deadline,review_notes,created_at')
      .eq('institution_id', membership.institution_id)
      .order('created_at', { ascending: false })

    if (fetchError) setError(fetchError.message)
    else setItems((data ?? []) as OwnOpportunity[])
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function handleClose(id: string) {
    if (!supabase) return
    setBusyId(id)
    setError('')
    setMessage('')
    const { error: rpcError } = await supabase.rpc('close_institution_opportunity', {
      p_opportunity_id: id,
    })
    if (rpcError) setError(rpcError.message)
    else {
      setMessage('Opportunity closed.')
      await reload()
    }
    setBusyId(null)
  }

  function openDateModal(item: OwnOpportunity, mode: 'reopen' | 'extend') {
    setDateModal({ item, mode })
    setNewDeadline(item.deadline ? item.deadline.slice(0, 10) : '')
    setError('')
    setMessage('')
  }

  async function handleReopenOrExtend(e: React.FormEvent) {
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

    const deadlineIso = newDeadline ? `${newDeadline}T23:59:59Z` : null
    const { error: rpcError } = await supabase.rpc(
      'reopen_or_extend_institution_opportunity',
      {
        p_opportunity_id: item.id,
        p_new_deadline: deadlineIso,
        p_reopen: mode === 'reopen',
      },
    )

    if (rpcError) {
      setError(rpcError.message)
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

  const isApproved = instStatus === 'approved'

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Manage Opportunities
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, edit, submit for DHIU review, or close your institution&apos;s listings.
          </p>
        </div>

        {isApproved && (
          <Link
            to="/organisation/opportunities/create"
            className="inline-flex items-center gap-2 rounded-full bg-edu-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-edu-700"
          >
            <Plus className="h-4 w-4" />
            Create Opportunity
          </Link>
        )}
      </div>

      {!loading && !isApproved && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <Lock className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">Institution Approval Required</p>
            <p className="mt-1 text-xs">
              Only DHIU-approved institutions can publish opportunities.{' '}
              <Link to="/organisation/profile" className="font-semibold underline">
                Check your institution profile
              </Link>
              .
            </p>
          </div>
        </div>
      )}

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
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No opportunities created yet.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-xs font-semibold text-edu-700">
                    {OPPORTUNITY_TYPE_LABELS[item.opportunity_type]}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[item.status]}`}
                  >
                    {item.status.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {item.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {item.location}
                  {item.deadline ? ` · Deadline ${item.deadline.slice(0, 10)}` : ''}
                </p>
                {item.review_notes && (
                  <p className="mt-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700">
                    <strong>Admin note:</strong> {item.review_notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {item.status !== 'closed' && item.status !== 'expired' && (
                  <Link
                    to={`/organisation/opportunities/${item.id}/edit`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                )}
                {item.status === 'published' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => openDateModal(item, 'extend')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100 disabled:opacity-50"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Extend Date
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleClose(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Close
                    </button>
                  </>
                )}
                {(item.status === 'closed' || item.status === 'expired') && (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => openDateModal(item, 'reopen')}
                    className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-edu-700 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reopen / Extend Date
                  </button>
                )}
              </div>
            </article>
          ))}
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
                  ? `Reopening "${dateModal.item.title}" will make it live again for applicants. You can also set or extend the deadline below.`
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
    </div>
  )
}
