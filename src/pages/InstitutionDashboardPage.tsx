import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  ShieldAlert,
} from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'

interface InstitutionSummary {
  id: string
  name: string
  institution_type: string
  official_email: string
  address: string | null
  verification_status: 'pending' | 'approved' | 'rejected' | 'suspended'
  review_notes: string | null
}

export function InstitutionDashboardPage() {
  const { session, profile } = useAuth()
  const [institution, setInstitution] = useState<InstitutionSummary | null>(null)
  const [oppCount, setOppCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase || !session?.user.id) return
    const client = supabase
    let active = true

    async function load() {
      setLoading(true)
      const { data: membership } = await client
        .from('institution_members')
        .select('institution_id')
        .eq('user_id', session!.user.id)
        .maybeSingle()

      if (!active) return
      if (!membership?.institution_id) {
        setInstitution(null)
        setLoading(false)
        return
      }

      const [instRes, oppCountRes] = await Promise.all([
        client
          .from('institutions')
          .select('id,name,institution_type,official_email,address,verification_status,review_notes')
          .eq('id', membership.institution_id)
          .maybeSingle(),
        client
          .from('opportunities')
          .select('id', { count: 'exact', head: true })
          .eq('institution_id', membership.institution_id),
      ])

      if (active) {
        setInstitution((instRes.data as InstitutionSummary) ?? null)
        setOppCount(oppCountRes.count ?? 0)
        setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [session])

  const status = institution?.verification_status

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs lg:col-span-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
            <Building2 className="h-3.5 w-3.5" />
            Single-Account Institution Owner
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {institution ? institution.name : 'Institution Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as <strong className="text-slate-900">{profile?.full_name}</strong> ·{' '}
            {profile?.email}
          </p>

          {loading ? (
            <p className="mt-4 text-xs text-slate-500">Loading institution details…</p>
          ) : institution ? (
            <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-xs text-slate-600 sm:grid-cols-3">
              <div>
                <span className="block font-semibold text-slate-800">Type</span>
                <span className="capitalize">{institution.institution_type}</span>
              </div>
              <div>
                <span className="block font-semibold text-slate-800">Official Email</span>
                <span>{institution.official_email}</span>
              </div>
              <div>
                <span className="block font-semibold text-slate-800">Location</span>
                <span>{institution.address ?? 'Not specified'}</span>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-600">
              Complete your institution profile to submit it for DHIU administrator verification.
            </p>
          )}
        </div>

        <div className="rounded-3xl border border-edu-100 bg-edu-600 p-6 text-white shadow-md shadow-edu-600/15 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-edu-100">
              Verification Status
            </span>
            {status === 'approved' ? (
              <CheckCircle2 className="h-5 w-5 text-white" />
            ) : status === 'suspended' ? (
              <ShieldAlert className="h-5 w-5 text-white" />
            ) : (
              <Clock className="h-5 w-5 text-edu-100" />
            )}
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold capitalize">
            {loading ? 'Loading…' : status ?? 'Not Submitted'}
          </p>
          <p className="mt-1 text-xs text-edu-100">
            {status === 'approved'
              ? 'Your institution is verified and can submit opportunities.'
              : status === 'suspended'
                ? 'This account is currently suspended by DHIU administration.'
                : 'DHIU administrator approval is required before publishing opportunities.'}
          </p>
          <Link
            to="/organisation/profile"
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-edu-600 hover:bg-edu-50"
          >
            {institution ? 'Manage Institution Profile' : 'Register Institution'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Opportunity Management Card */}
      <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-edu-50 text-edu-600">
              {status === 'approved' ? (
                <Briefcase className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Opportunities ({oppCount})
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {status === 'approved'
                  ? 'Create jobs, DORA programmes, academic exchanges, or internships and submit them for DHIU approval.'
                  : 'Pending, rejected, or unsubmitted institutions cannot publish opportunities yet.'}
              </p>
            </div>
          </div>

          {status === 'approved' && (
            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/organisation/opportunities"
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                View All
              </Link>
              <Link
                to="/organisation/opportunities/create"
                className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Opportunity
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
