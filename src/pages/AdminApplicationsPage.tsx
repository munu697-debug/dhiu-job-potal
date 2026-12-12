import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { ExportButtons } from '../components/common/ExportButtons'
import type { ExportSection } from '../lib/utils/exportDetails'

interface AdminAppRow {
  id: string
  status: string
  submitted_at: string
  opportunities: {
    title: string
    opportunity_type: string
    institutions: { name: string } | null
  } | null
  profiles: { full_name: string; email: string } | null
}

interface TrainingAppRow {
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

const TRAINING_STATUSES = [
  'submitted',
  'under_review',
  'clarification_required',
  'shortlisted',
  'selected',
  'waitlisted',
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

function adminAppToSection(row: AdminAppRow): ExportSection {
  return {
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
  }
}

export function AdminApplicationsPage() {
  const [tab, setTab] = useState<'opportunities' | 'training'>('opportunities')
  const [items, setItems] = useState<AdminAppRow[]>([])
  const [trainingItems, setTrainingItems] = useState<TrainingAppRow[]>([])
  const [trainingLoaded, setTrainingLoaded] = useState(false)
  const [filter, setFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase
      .from('applications')
      .select(
        'id,status,submitted_at,opportunities(title,opportunity_type,institutions(name)),profiles!applications_applicant_id_fkey(full_name,email)',
      )
      .order('submitted_at', { ascending: false })
      .limit(100)
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) setError(fetchError.message)
        else setItems((data ?? []) as unknown as AdminAppRow[])
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!supabase || tab !== 'training' || trainingLoaded) return
    let active = true
    void supabase
      .from('training_programme_applications')
      .select('id,reference_number,intake_year,dhiu_programme,applicant_name,applicant_email,status,internal_notes,created_at')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (!active) return
        if (data) setTrainingItems(data as TrainingAppRow[])
        setTrainingLoaded(true)
      })
    return () => {
      active = false
    }
  }, [tab, trainingLoaded])

  async function updateTrainingStatus(id: string, status: string) {
    if (!supabase) return
    const { error: upErr } = await supabase
      .from('training_programme_applications')
      .update({ status })
      .eq('id', id)
    if (!upErr) {
      setTrainingItems((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
    }
  }

  const visible =
    filter === 'all' ? items : items.filter((i) => i.status === filter)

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
          <p className="mt-1 text-sm text-slate-600">
            Monitor platform-wide applications and download full or individual reports.
          </p>
        </div>

        {visible.length > 0 && (
          <ExportButtons
            filename="dhiu-applications-report"
            title="Applications Overview Report"
            subtitle={`Filter: ${filter} (${visible.length} application(s))`}
            sections={() => visible.map(adminAppToSection)}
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

      {tab === 'training' ? (
        trainingItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No Morocco Training Programme applications submitted yet.
          </div>
        ) : (
          <div className="space-y-3">
            {trainingItems.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-xs"
              >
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
                <select
                  value={row.status}
                  onChange={(e) => void updateTrainingStatus(row.id, e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold capitalize text-slate-700"
                >
                  {TRAINING_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st.replace('_', ' ')}
                    </option>
                  ))}
                </select>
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
        <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Applicant</th>
                <th className="px-5 py-3.5">Opportunity</th>
                <th className="px-5 py-3.5">Institution</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Submitted</th>
                <th className="px-5 py-3.5 text-right">Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/50">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">
                      {row.profiles?.full_name ?? 'Applicant'}
                    </p>
                    <p className="text-xs text-slate-500">{row.profiles?.email ?? ''}</p>
                  </td>
                  <td className="px-5 py-3.5 font-medium text-slate-800">
                    {row.opportunities?.title ?? 'Opportunity'}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {row.opportunities?.institutions?.name ?? 'Institution'}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-edu-700">
                      {row.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    {new Date(row.submitted_at).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <ExportButtons
                      compact
                      filename={`application-${row.profiles?.full_name ?? row.id}`}
                      title={`Application — ${row.profiles?.full_name ?? 'Applicant'}`}
                      subtitle={row.opportunities?.title ?? 'Opportunity'}
                      sections={() => [adminAppToSection(row)]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
        </>
      )}
    </div>
  )
}
