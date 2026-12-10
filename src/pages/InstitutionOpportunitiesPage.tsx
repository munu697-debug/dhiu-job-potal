import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Edit3, Lock, Plus, XCircle } from 'lucide-react'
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
                {item.status !== 'closed' && (
                  <Link
                    to={`/organisation/opportunities/${item.id}/edit`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                )}
                {item.status === 'published' && (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleClose(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Close
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
