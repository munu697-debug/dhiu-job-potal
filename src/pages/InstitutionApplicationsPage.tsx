import { useCallback, useEffect, useState } from 'react'
import { Calendar, Download, Users } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import { openSignedDocument } from '../services/documents/documentService'
import { ExportButtons } from '../components/common/ExportButtons'
import type { ExportSection } from '../lib/utils/exportDetails'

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

function institutionAppToSection(app: InstitutionApplicationRow): ExportSection {
  return {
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
  }
}

export function InstitutionApplicationsPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [items, setItems] = useState<InstitutionApplicationRow[]>([])
  const [filter, setFilter] = useState<string>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [interviewDates, setInterviewDates] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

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

    if (fetchError) setError(fetchError.message)
    else setItems((data ?? []) as unknown as InstitutionApplicationRow[])
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function updateStatus(
    id: string,
    newStatus: 'under_review' | 'shortlisted' | 'interview' | 'rejected' | 'accepted',
  ) {
    if (!supabase) return
    const interviewVal = interviewDates[id]
    if (newStatus === 'interview' && !interviewVal) {
      setError('Select an interview date and time before scheduling.')
      return
    }
    setBusyId(id)
    setError('')
    setMessage('')

    const { error: rpcError } = await supabase.rpc('update_application_status', {
      p_application_id: id,
      p_new_status: newStatus,
      p_notes: (notes[id] ?? '').trim() || null,
      p_interview_at:
        newStatus === 'interview' && interviewVal
          ? new Date(interviewVal).toISOString()
          : null,
    })

    if (rpcError) setError(rpcError.message)
    else {
      setMessage(`Applicant updated to ${newStatus.replace('_', ' ')}.`)
      void supabase.functions.invoke('send-notifications').catch(() => {})
      await reload()
    }
    setBusyId(null)
  }

  const visible =
    filter === 'all' ? items : items.filter((item) => item.status === filter)

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Applicant Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review applications received for your institution&apos;s published opportunities.
          </p>
        </div>

        {visible.length > 0 && (
          <ExportButtons
            filename="institution-applicants-report"
            title="Institution Applicants Report"
            subtitle={`Filter: ${filter} (${visible.length} applicant(s))`}
            sections={() => visible.map(institutionAppToSection)}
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
      {message && (
        <p role="status" className="rounded-2xl bg-edu-50 p-4 text-sm text-edu-800">
          {message}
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
                  <p className="text-xs text-slate-500">
                    {app.profiles?.email ?? ''}
                    {app.profiles?.phone ? ` · ${app.profiles.phone}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons
                    compact
                    filename={`applicant-${app.profiles?.full_name ?? app.id}`}
                    title={`Applicant Details — ${app.profiles?.full_name ?? 'Applicant'}`}
                    subtitle={app.opportunities?.title ?? 'Opportunity'}
                    sections={() => [institutionAppToSection(app)]}
                  />
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-800">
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
                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Decision Note (optional)
                      <input
                        type="text"
                        value={notes[app.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        placeholder="Feedback or instructions..."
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
                      onClick={() => void updateStatus(app.id, 'under_review')}
                      className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Under Review
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateStatus(app.id, 'shortlisted')}
                      className="rounded-full bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      Shortlist
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateStatus(app.id, 'interview')}
                      className="rounded-full bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Schedule Interview
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateStatus(app.id, 'accepted')}
                      className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void updateStatus(app.id, 'rejected')}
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
    </div>
  )
}
