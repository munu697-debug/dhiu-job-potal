import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { dashboardPath, type AccountRole } from '../features/auth/types'
import { supabase } from '../lib/supabase/client'

type VerificationRecord = {
  id: string
  status: 'pending' | 'approved' | 'rejected'
  submitted_at: string
  reviewed_at: string | null
  review_notes: string | null
  submitted_details: { dhiu_id: string; programme: string }
}

const labels: Record<string, string> = {
  hudawi: 'Hudawi', degree_student: 'IDSEP student', pg_student: 'PG student',
}

export function VerificationProfilePage() {
  const { session, role } = useAuth()
  const [history, setHistory] = useState<VerificationRecord[]>([])
  const [details, setDetails] = useState<Record<string, string | number | null> | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const isHudawi = role === 'hudawi'
  const userId = session?.user.id

  useEffect(() => {
    if (!supabase || !userId || !role) return
    const client = supabase
    let active = true
    async function load() {
      setLoading(true)
      const [records, profile] = await Promise.all([
        client.from('verification_records').select('id,status,submitted_at,reviewed_at,review_notes,submitted_details').eq('user_id', userId).order('submitted_at', { ascending: false }),
        client.from(isHudawi ? 'hudawi_profiles' : 'student_profiles').select('*').eq('user_id', userId).maybeSingle(),
      ])
      if (!active) return
      setError(records.error?.message ?? profile.error?.message ?? '')
      setHistory((records.data ?? []) as VerificationRecord[])
      setDetails(profile.data as Record<string, string | number | null> | null)
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, role, isHudawi])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId) return
    const form = new FormData(event.currentTarget)
    setBusy(true); setError(''); setNotice('')
    const { error: submitError } = await supabase.rpc('submit_dhiu_verification', {
      p_dhiu_id: String(form.get('dhiu_id') ?? '').trim(),
      p_programme: String(form.get('programme') ?? '').trim(),
      p_graduation_year: isHudawi ? Number(form.get('graduation_year')) : null,
      p_department: isHudawi ? null : String(form.get('department') ?? '').trim(),
      p_academic_year: isHudawi ? null : String(form.get('academic_year') ?? '').trim(),
    })
    if (submitError) setError(submitError.message)
    else {
      setNotice('Your details were submitted for DHIU administrator review.')
      const [records, profile] = await Promise.all([
        supabase.from('verification_records').select('id,status,submitted_at,reviewed_at,review_notes,submitted_details').eq('user_id', userId).order('submitted_at', { ascending: false }),
        supabase.from(isHudawi ? 'hudawi_profiles' : 'student_profiles').select('*').eq('user_id', userId).maybeSingle(),
      ])
      if (records.error || profile.error) setError(records.error?.message ?? profile.error?.message ?? '')
      else { setHistory(records.data as VerificationRecord[]); setDetails(profile.data as Record<string, string | number | null> | null) }
    }
    setBusy(false)
  }

  const latest = history[0]
  const maySubmit = !latest || latest.status === 'rejected'
  return <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
    <Link to={dashboardPath(role as AccountRole)} className="text-sm font-semibold text-edu-600">← Back to dashboard</Link>
    <h1 className="mt-6 font-display text-3xl font-bold text-edu-900">{labels[role ?? ''] ?? 'DHIU'} verification</h1>
    <p className="mt-2 text-sm text-slate-600">Submit your actual DHIU details. An administrator will review them against authorised records. Entering an ID does not approve your account automatically.</p>
    {loading ? <p className="mt-8" role="status">Loading verification details…</p> : <>
      {latest && <div className="mt-6 rounded-2xl border border-edu-100 bg-edu-50 p-5">
        <p className="font-semibold capitalize text-edu-900">Latest request: {latest.status}</p>
        <p className="mt-1 text-sm text-slate-600">Submitted {new Date(latest.submitted_at).toLocaleDateString()}</p>
        {latest.review_notes && <p className="mt-2 text-sm text-slate-700">Review note: {latest.review_notes}</p>}
      </div>}
      {maySubmit && <form onSubmit={submit} className="mt-7 space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-xl font-bold">{latest ? 'Submit corrected details' : 'Request verification'}</h2>
        <label className="block text-sm font-semibold">DHIU ID<input name="dhiu_id" required minLength={2} maxLength={80} defaultValue={String(details?.dhiu_id ?? '')} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3" /></label>
        <label className="block text-sm font-semibold">Programme<input name="programme" required minLength={2} maxLength={160} defaultValue={String(details?.programme ?? '')} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3" /></label>
        {isHudawi ? <label className="block text-sm font-semibold">Graduation year<input name="graduation_year" type="number" required min={1950} max={2100} defaultValue={String(details?.graduation_year ?? '')} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3" /></label> : <>
          <label className="block text-sm font-semibold">Department<input name="department" required minLength={2} maxLength={160} defaultValue={String(details?.department ?? '')} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3" /></label>
          <label className="block text-sm font-semibold">Academic year<input name="academic_year" required maxLength={80} defaultValue={String(details?.academic_year ?? '')} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3" /></label>
        </>}
        <button disabled={busy} className="rounded-full bg-edu-600 px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Submit for review'}</button>
      </form>}
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="mt-4 rounded-xl bg-edu-50 p-4 text-sm text-edu-800" role="status">{notice}</p>}
      {history.length > 0 && <section className="mt-8"><h2 className="font-display text-xl font-bold">Review history</h2><ul className="mt-3 space-y-2">{history.map(item => <li key={item.id} className="rounded-xl border border-slate-200 p-4 text-sm"><span className="font-semibold capitalize">{item.status}</span> · {new Date(item.submitted_at).toLocaleDateString()} · DHIU ID {item.submitted_details.dhiu_id}{item.reviewed_at && ` · Reviewed ${new Date(item.reviewed_at).toLocaleDateString()}`}</li>)}</ul></section>}
    </>}
  </div>
}
