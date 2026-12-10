import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { ExportButtons } from '../components/common/ExportButtons'
import type { ExportSection } from '../lib/utils/exportDetails'

type InstStatus = 'pending' | 'approved' | 'rejected' | 'suspended'

interface InstitutionRow {
  id: string
  name: string
  institution_type: string
  description: string | null
  official_email: string
  phone: string | null
  address: string | null
  website: string | null
  verification_status: InstStatus
  review_notes: string | null
  created_at: string
  verified_at: string | null
}

const FILTER_TABS: (InstStatus | 'all')[] = [
  'all',
  'pending',
  'approved',
  'rejected',
  'suspended',
]

function institutionToSection(inst: InstitutionRow): ExportSection {
  return {
    heading: inst.name,
    fields: [
      { label: 'Institution Type', value: inst.institution_type },
      { label: 'Verification Status', value: inst.verification_status },
      { label: 'Official Email', value: inst.official_email },
      { label: 'Phone', value: inst.phone ?? 'Not provided' },
      { label: 'Address / Location', value: inst.address ?? 'Not provided' },
      { label: 'Website', value: inst.website ?? 'Not provided' },
      { label: 'Description', value: inst.description ?? '—' },
      { label: 'Review Notes', value: inst.review_notes ?? '—' },
      { label: 'Registered On', value: new Date(inst.created_at).toLocaleString() },
    ],
  }
}

export function AdminInstitutionsPage() {
  const [items, setItems] = useState<InstitutionRow[]>([])
  const [filter, setFilter] = useState<InstStatus | 'all'>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('institutions')
      .select(
        'id,name,institution_type,description,official_email,phone,address,website,verification_status,review_notes,created_at,verified_at',
      )
      .order('created_at', { ascending: false })

    if (fetchError) {
      setError(fetchError.message)
    } else {
      setItems((data ?? []) as InstitutionRow[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function handleDecision(
    id: string,
    decision: 'approved' | 'rejected' | 'suspended',
  ) {
    if (!supabase) return
    const note = (notes[id] ?? '').trim()
    if ((decision === 'rejected' || decision === 'suspended') && !note) {
      setError('Enter a reason before rejecting or suspending an institution.')
      return
    }
    setBusyId(id)
    setError('')
    setMessage('')

    const { error: rpcError } = await supabase.rpc('review_institution', {
      p_institution_id: id,
      p_decision: decision,
      p_review_notes: note || null,
    })

    if (rpcError) {
      setError(rpcError.message)
    } else {
      setMessage(`Institution marked as ${decision}.`)
      await reload()
    }
    setBusyId(null)
  }

  const visible =
    filter === 'all'
      ? items
      : items.filter((item) => item.verification_status === filter)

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
            Institution Management &amp; Verification
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Approve, reject, suspend, or reactivate registered institutions, and export full or individual reports.
          </p>
        </div>

        {visible.length > 0 && (
          <ExportButtons
            filename="dhiu-institutions-report"
            title="Registered Institutions Report"
            subtitle={`Filter: ${filter} (${visible.length} institution(s))`}
            sections={() => visible.map(institutionToSection)}
          />
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((tab) => {
          const count =
            tab === 'all'
              ? items.length
              : items.filter((i) => i.verification_status === tab).length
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
          Loading institutions…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No institutions found in this category.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((inst) => (
            <article
              key={inst.id}
              className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-edu-50 text-edu-600">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {inst.name}
                    </h2>
                    <p className="text-xs text-slate-500 capitalize">
                      {inst.institution_type} · {inst.official_email}
                      {inst.address ? ` · ${inst.address}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons
                    compact
                    filename={`institution-${inst.name}`}
                    title={`Institution Details — ${inst.name}`}
                    subtitle={inst.official_email}
                    sections={() => [institutionToSection(inst)]}
                  />
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      inst.verification_status === 'approved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : inst.verification_status === 'pending'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {inst.verification_status === 'approved' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : inst.verification_status === 'pending' ? (
                      <Clock className="h-3.5 w-3.5" />
                    ) : inst.verification_status === 'suspended' ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    {inst.verification_status}
                  </span>
                </div>
              </div>

              {inst.description && (
                <p className="mt-3 text-sm text-slate-600">{inst.description}</p>
              )}

              {inst.review_notes && (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  <strong>Current review note:</strong> {inst.review_notes}
                </p>
              )}

              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Review / Suspension Note (required for Reject or Suspend)
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={notes[inst.id] ?? ''}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [inst.id]: e.target.value }))
                    }
                    placeholder="Optional approval note, or reason for rejection/suspension..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal focus:border-edu-600 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap gap-2.5">
                  {inst.verification_status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleDecision(inst.id, 'approved')}
                      className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                    >
                      {inst.verification_status === 'suspended'
                        ? 'Reactivate (Approve)'
                        : 'Approve'}
                    </button>
                  )}

                  {inst.verification_status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleDecision(inst.id, 'rejected')}
                      className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}

                  {inst.verification_status === 'approved' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleDecision(inst.id, 'suspended')}
                      className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
