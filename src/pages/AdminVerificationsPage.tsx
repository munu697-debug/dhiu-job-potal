import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'

type Request = {
  id: string
  user_id: string
  verification_type: string
  status: 'pending' | 'approved' | 'rejected'
  submitted_at: string
  reviewed_at: string | null
  review_notes: string | null
  submitted_details: { dhiu_id?: string; programme?: string; graduation_year?: number; department?: string; academic_year?: string }
}
type Candidate = { id: string; full_name: string; email: string }

const labels: Record<string, string> = {
  hudawi: 'Hudawi', degree_student: 'IDSEP student', pg_student: 'PG student',
}

export function AdminVerificationsPage() {
  const [requests, setRequests] = useState<Request[]>([])
  const [people, setPeople] = useState<Record<string, Candidate>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const columns = 'id,user_id,verification_type,status,submitted_at,reviewed_at,review_notes,submitted_details'
    const [pending, recent] = await Promise.all([
      supabase.from('verification_records').select(columns).eq('status', 'pending').order('submitted_at', { ascending: true }),
      supabase.from('verification_records').select(columns).neq('status', 'pending').order('reviewed_at', { ascending: false }).limit(50),
    ])
    const listError = pending.error ?? recent.error
    if (listError) { setError(listError.message); setLoading(false); return }
    const items = ([...(pending.data ?? []), ...(recent.data ?? [])]) as Request[]
    const ids = [...new Set(items.map(item => item.user_id))]
    if (ids.length) {
      const profiles = await supabase.from('profiles').select('id,full_name,email').in('id', ids)
      if (profiles.error) { setError(profiles.error.message); setLoading(false); return }
      setPeople(Object.fromEntries(((profiles.data ?? []) as Candidate[]).map(p => [p.id, p])))
    } else { setPeople({}) }
    setRequests(items); setLoading(false)
  }, [])

  useEffect(() => { void Promise.resolve().then(reload) }, [reload])

  async function review(id: string, decision: 'approved' | 'rejected') {
    if (!supabase) return
    const note = (notes[id] ?? '').trim()
    if (decision === 'rejected' && !note) { setError('Enter a reason before rejecting.'); return }
    setBusy(id); setError(''); setMessage('')
    const { error: reviewError } = await supabase.rpc('review_dhiu_verification', {
      p_request_id: id, p_decision: decision, p_review_notes: note || null,
    })
    if (reviewError) setError(reviewError.message)
    else { setMessage(`Request ${decision}.`); await reload() }
    setBusy(null)
  }

  return <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
    <Link to="/secure-admin/dashboard" className="text-sm font-semibold text-edu-600">← Admin dashboard</Link>
    <h1 className="mt-6 font-display text-3xl font-bold text-edu-900">DHIU verification review</h1>
    <p className="mt-2 text-sm text-slate-600">Compare the submitted ID and academic details with authorised DHIU records before deciding. The app does not automatically verify IDs.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="mt-5 rounded-xl bg-edu-50 p-4 text-sm text-edu-800">{message}</p>}
    {loading ? <p className="mt-8" role="status">Loading requests…</p> : <>
      <h2 className="mt-8 font-display text-xl font-bold">Pending ({requests.filter(r => r.status === 'pending').length})</h2>
      {requests.filter(r => r.status === 'pending').length === 0 && <p className="mt-3 text-sm text-slate-600">No pending requests.</p>}
      <div className="mt-4 space-y-4">{requests.filter(r => r.status === 'pending').map(item => {
        const person = people[item.user_id]
        const identity = item.submitted_details
        return <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-lg font-bold">{person?.full_name ?? 'Account unavailable'}</h3><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{labels[item.verification_type]}</span></div>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">Email</dt><dd>{person?.email ?? 'Unavailable'}</dd></div>
            <div><dt className="font-semibold">DHIU ID</dt><dd>{identity?.dhiu_id ?? 'Unavailable'}</dd></div>
            <div><dt className="font-semibold">Programme</dt><dd>{identity?.programme ?? 'Unavailable'}</dd></div>
            <div><dt className="font-semibold">{item.verification_type === 'hudawi' ? 'Graduation year' : 'Department / academic year'}</dt><dd>{item.verification_type === 'hudawi' ? identity?.graduation_year : `${identity?.department ?? ''} / ${identity?.academic_year ?? ''}`}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-slate-500">Submitted {new Date(item.submitted_at).toLocaleString()}</p>
          <label className="mt-5 block text-sm font-semibold">Review note (required for rejection)<textarea value={notes[item.id] ?? ''} onChange={e => setNotes(previous => ({ ...previous, [item.id]: e.target.value }))} maxLength={2000} rows={2} className="mt-2 w-full rounded-xl border border-slate-300 p-3" /></label>
          <div className="mt-4 flex gap-3"><button disabled={busy !== null || !identity.dhiu_id} onClick={() => void review(item.id, 'approved')} className="rounded-full bg-edu-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve</button><button disabled={busy !== null || !identity.dhiu_id} onClick={() => void review(item.id, 'rejected')} className="rounded-full border border-red-200 px-5 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">Reject</button></div>
        </article>
      })}</div>
      <h2 className="mt-10 font-display text-xl font-bold">Recent decisions</h2>
      <ul className="mt-4 space-y-2">{requests.filter(r => r.status !== 'pending').map(item => <li key={item.id} className="rounded-xl border border-slate-200 p-4 text-sm"><strong>{people[item.user_id]?.full_name ?? 'Account unavailable'}</strong> · {labels[item.verification_type]} · <span className="capitalize">{item.status}</span> · DHIU ID {item.submitted_details.dhiu_id}{item.review_notes && <p className="mt-1 text-slate-600">{item.review_notes}</p>}</li>)}</ul>
    </>}
  </div>
}
