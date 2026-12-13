import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, LayoutGrid, List, ShieldCheck, XCircle } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { ExportButtons } from '../components/common/ExportButtons'
import type { ExportSection } from '../lib/utils/exportDetails'

type VerifStatus = 'pending' | 'approved' | 'rejected'

type Request = {
  id: string
  user_id: string
  verification_type: string
  status: VerifStatus
  submitted_at: string
  reviewed_at: string | null
  review_notes: string | null
  submitted_details: {
    dhiu_id?: string
    programme?: string
    graduation_year?: number
    department?: string
    academic_year?: string
  }
}

type Candidate = { id: string; full_name: string; email: string }

const ROLE_LABELS: Record<string, string> = {
  hudawi: 'Hudawi',
  degree_student: 'UG Student',
  pg_student: 'PG Student',
}

const FILTER_TABS: (VerifStatus | 'all')[] = ['all', 'pending', 'approved', 'rejected']

export function AdminVerificationsPage() {
  const [requests, setRequests] = useState<Request[]>([])
  const [people, setPeople] = useState<Record<string, Candidate>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<VerifStatus | 'all'>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data, error: listError } = await supabase
      .from('verification_records')
      .select(
        'id,user_id,verification_type,status,submitted_at,reviewed_at,review_notes,submitted_details',
      )
      .order('submitted_at', { ascending: false })
      .limit(100)

    if (listError) {
      setError(listError.message)
      setLoading(false)
      return
    }

    const items = (data ?? []) as Request[]
    const ids = Array.from(new Set(items.map((i) => i.user_id)))
    if (ids.length) {
      const profiles = await supabase
        .from('profiles')
        .select('id,full_name,email')
        .in('id', ids)
      if (profiles.error) {
        setError(profiles.error.message)
        setLoading(false)
        return
      }
      setPeople(
        Object.fromEntries(((profiles.data ?? []) as Candidate[]).map((p) => [p.id, p])),
      )
    } else {
      setPeople({})
    }
    setRequests(items)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function review(id: string, decision: 'approved' | 'rejected') {
    if (!supabase) return
    const note = (notes[id] ?? '').trim()
    if (decision === 'rejected' && !note) {
      setError('Enter a reason before rejecting.')
      return
    }
    setBusy(id)
    setError('')
    setMessage('')
    const { error: reviewError } = await supabase.rpc('review_dhiu_verification', {
      p_request_id: id,
      p_decision: decision,
      p_review_notes: note || null,
    })
    if (reviewError) setError(reviewError.message)
    else {
      setMessage(`Verification request ${decision}.`)
      await reload()
    }
    setBusy(null)
  }

  function requestToSection(item: Request): ExportSection {
    const person = people[item.user_id]
    const identity = item.submitted_details
    return {
      heading: `${person?.full_name ?? 'Applicant'} (${ROLE_LABELS[item.verification_type] ?? item.verification_type})`,
      fields: [
        { label: 'Email', value: person?.email ?? 'Unavailable' },
        { label: 'DHIU ID', value: identity?.dhiu_id ?? 'Unavailable' },
        { label: 'Programme', value: identity?.programme ?? 'Unavailable' },
        {
          label: item.verification_type === 'hudawi' ? 'Graduation Year' : 'Department / Year',
          value:
            item.verification_type === 'hudawi'
              ? String(identity?.graduation_year ?? '—')
              : `${identity?.department ?? ''} / ${identity?.academic_year ?? ''}`,
        },
        { label: 'Status', value: item.status },
        { label: 'Review Notes', value: item.review_notes ?? '—' },
        { label: 'Submitted On', value: new Date(item.submitted_at).toLocaleString() },
      ],
    }
  }

  const visible =
    filter === 'all' ? requests : requests.filter((r) => r.status === filter)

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
            Users Verification &amp; Review
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare submitted DHIU admission IDs and academic details with official records before approving.
          </p>
        </div>

        {visible.length > 0 && (
          <ExportButtons
            filename="dhiu-user-verifications"
            title="Users Verification Report"
            subtitle={`Filter: ${filter} (${visible.length} record(s))`}
            sections={() => visible.map(requestToSection)}
          />
        )}
      </div>

      {/* Filter Tabs & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => {
            const count =
              tab === 'all'
                ? requests.length
                : requests.filter((r) => r.status === tab).length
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
                {tab} ({count})
              </button>
            )
          })}
        </div>

        <div className="inline-flex items-center rounded-full border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`rounded-full p-1.5 transition-colors ${
              viewMode === 'list' ? 'bg-edu-600 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`rounded-full p-1.5 transition-colors ${
              viewMode === 'grid' ? 'bg-edu-600 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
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
          Loading verification requests…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No verification requests found in this category.
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-4'}>
          {visible.map((item) => {
            const person = people[item.user_id]
            const identity = item.submitted_details
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-edu-50 text-edu-600">
                        <ShieldCheck className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-base font-bold text-slate-900">
                          {person?.full_name ?? 'Account unavailable'}
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                          {ROLE_LABELS[item.verification_type] ?? item.verification_type} ·{' '}
                          {person?.email ?? 'Unavailable'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        item.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : item.status === 'pending'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {item.status === 'approved' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : item.status === 'pending' ? (
                        <Clock className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {item.status}
                    </span>
                  </div>

                  <dl className="mt-4 grid gap-2 rounded-2xl bg-slate-50 p-3.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="font-semibold text-slate-500">DHIU ID</dt>
                      <dd className="font-semibold text-slate-900">
                        {identity?.dhiu_id ?? 'Unavailable'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="font-semibold text-slate-500">Programme</dt>
                      <dd className="truncate text-slate-800">
                        {identity?.programme ?? 'Unavailable'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="font-semibold text-slate-500">
                        {item.verification_type === 'hudawi' ? 'Graduation' : 'Dept / Year'}
                      </dt>
                      <dd className="text-slate-800">
                        {item.verification_type === 'hudawi'
                          ? identity?.graduation_year ?? '—'
                          : `${identity?.department ?? ''} / ${identity?.academic_year ?? ''}`}
                      </dd>
                    </div>
                  </dl>

                  {item.review_notes && (
                    <p className="mt-3 text-xs text-slate-600">
                      <strong>Note:</strong> {item.review_notes}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      {new Date(item.submitted_at).toLocaleDateString()}
                    </span>
                    <ExportButtons
                      compact
                      filename={`verification-${person?.full_name ?? item.id}`}
                      title={`User Verification — ${person?.full_name ?? 'Applicant'}`}
                      subtitle={ROLE_LABELS[item.verification_type] ?? item.verification_type}
                      sections={() => [requestToSection(item)]}
                    />
                  </div>

                  {item.status === 'pending' && (
                    <>
                      <input
                        type="text"
                        value={notes[item.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Review note (required for reject)..."
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-edu-600 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy !== null || !identity.dhiu_id}
                          onClick={() => void review(item.id, 'approved')}
                          className="flex-1 rounded-full bg-edu-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null || !identity.dhiu_id}
                          onClick={() => void review(item.id, 'rejected')}
                          className="flex-1 rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
