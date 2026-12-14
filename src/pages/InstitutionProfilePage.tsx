import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import {
  DEFAULT_IDSP_CONFIG,
  DEFAULT_INSTITUTION_CATEGORIES,
  loadProgrammeConfig,
  type InstitutionCategoryOption,
} from '../data/programmeFormsData'

interface InstitutionRecord {
  id: string
  name: string
  institution_type: 'institute' | 'mosque' | 'smf' | 'other'
  description: string | null
  official_email: string
  phone: string | null
  address: string | null
  website: string | null
  verification_status: 'pending' | 'approved' | 'rejected' | 'suspended'
  review_notes: string | null
  verified_at: string | null
}

const STATUS_BADGE: Record<
  InstitutionRecord['verification_status'],
  { label: string; style: string; icon: typeof Clock }
> = {
  pending: {
    label: 'Pending DHIU Review',
    style: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: Clock,
  },
  approved: {
    label: 'Approved & Verified',
    style: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    icon: CheckCircle2,
  },
  rejected: {
    label: 'Rejected — Update & Resubmit',
    style: 'border-red-200 bg-red-50 text-red-900',
    icon: XCircle,
  },
  suspended: {
    label: 'Account Suspended',
    style: 'border-red-300 bg-red-50 text-red-900',
    icon: ShieldAlert,
  },
}

export function InstitutionProfilePage() {
  const { session, profile } = useAuth()
  const [institution, setInstitution] = useState<InstitutionRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [categories, setCategories] = useState<InstitutionCategoryOption[]>(
    DEFAULT_INSTITUTION_CATEGORIES,
  )

  const userId = session?.user.id

  const loadInstitution = useCallback(async () => {
    if (!supabase || !userId) return
    setLoading(true)
    setError('')
    const { data: membership, error: memError } = await supabase
      .from('institution_members')
      .select('institution_id')
      .eq('user_id', userId)
      .maybeSingle()

    if (memError) {
      setError(memError.message)
      setLoading(false)
      return
    }

    if (!membership?.institution_id) {
      setInstitution(null)
      setLoading(false)
      return
    }

    const { data: inst, error: instError } = await supabase
      .from('institutions')
      .select(
        'id,name,institution_type,description,official_email,phone,address,website,verification_status,review_notes,verified_at',
      )
      .eq('id', membership.institution_id)
      .single()

    if (instError) setError(instError.message)
    else setInstitution(inst as InstitutionRecord)
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(loadInstitution)
    void loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG).then((rec) => {
      if (rec.config.institutionCategories?.length) {
        setCategories(rec.config.institutionCategories)
      }
    })
  }, [loadInstitution])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setNotice('')

    const selectedCatId = String(form.get('institution_type') ?? 'institute')
    const matchedCat = categories.find((c) => c.id === selectedCatId)

    const { error: rpcError } = await supabase.rpc('submit_institution_profile', {
      p_name: String(form.get('name') ?? '').trim(),
      p_institution_type: matchedCat?.dbType ?? 'institute',
      p_official_email: String(form.get('official_email') ?? '').trim(),
      p_description: String(form.get('description') ?? '').trim() || null,
      p_phone: String(form.get('phone') ?? '').trim() || null,
      p_address: String(form.get('address') ?? '').trim() || null,
      p_website: String(form.get('website') ?? '').trim() || null,
    })

    if (rpcError) {
      setError(rpcError.message)
    } else {
      setNotice(
        institution
          ? 'Institution profile updated.'
          : 'Institution registered and submitted for DHIU administrator verification.',
      )
      await loadInstitution()
    }
    setBusy(false)
  }

  const statusMeta = institution ? STATUS_BADGE[institution.verification_status] : null
  const StatusIcon = statusMeta?.icon ?? Building2
  const isSuspended = institution?.verification_status === 'suspended'

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          to="/organisation/dashboard"
          className="text-xs font-semibold text-edu-600 hover:underline"
        >
          ← Back to Institution Dashboard
        </Link>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Institution Profile &amp; Verification
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Each institution has one registered owner account. Only DHIU-approved institutions can publish opportunities.
        </p>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading institution profile…
        </div>
      ) : (
        <>
          {statusMeta && institution && (
            <div className={`rounded-2xl border p-5 ${statusMeta.style}`}>
              <div className="flex items-center gap-2.5 font-display text-sm font-bold">
                <StatusIcon className="h-5 w-5 shrink-0" />
                <span>Status: {statusMeta.label}</span>
              </div>
              {institution.review_notes && (
                <p className="mt-2 text-xs leading-relaxed">
                  <strong>Administrator note:</strong> {institution.review_notes}
                </p>
              )}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Institution Name
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={200}
                  disabled={isSuspended}
                  defaultValue={institution?.name ?? profile?.full_name ?? ''}
                  placeholder="e.g. Sabeelul Hidaya Islamic College"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Institution Type
                <select
                  name="institution_type"
                  disabled={isSuspended}
                  defaultValue={institution?.institution_type ?? 'institute'}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Official Email
                <input
                  name="official_email"
                  type="email"
                  required
                  disabled={isSuspended}
                  defaultValue={institution?.official_email ?? profile?.email ?? ''}
                  placeholder="office@institution.org"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Phone Number
                <input
                  name="phone"
                  type="tel"
                  disabled={isSuspended}
                  defaultValue={institution?.phone ?? profile?.phone ?? ''}
                  placeholder="+91"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Address / Location
                <input
                  name="address"
                  disabled={isSuspended}
                  defaultValue={institution?.address ?? ''}
                  placeholder="Chemmad, Malappuram, Kerala"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Website (optional)
                <input
                  name="website"
                  type="url"
                  disabled={isSuspended}
                  defaultValue={institution?.website ?? ''}
                  placeholder="https://example.org"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              About Institution
              <textarea
                name="description"
                rows={4}
                maxLength={3000}
                disabled={isSuspended}
                defaultValue={institution?.description ?? ''}
                placeholder="Briefly describe your institution, academic programmes, or community focus..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none disabled:bg-slate-50"
              />
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
                {notice}
              </p>
            )}

            {!isSuspended && (
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-edu-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-edu-700 disabled:opacity-50"
              >
                {busy
                  ? 'Saving…'
                  : institution
                    ? institution.verification_status === 'rejected'
                      ? 'Resubmit for Verification'
                      : 'Save Institution Profile'
                    : 'Submit for Verification'}
              </button>
            )}
          </form>
        </>
      )}
    </div>
  )
}
