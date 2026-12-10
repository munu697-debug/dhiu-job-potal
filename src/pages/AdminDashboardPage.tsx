import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import {
  fetchApprovedInstitutions,
  fetchPublishedOpportunities,
} from '../services/opportunities/opportunityService'
import { OPPORTUNITY_TYPE_LABELS } from '../lib/permissions/eligibility'
import type { Institution, Opportunity } from '../types/opportunity'

interface RecentRecord {
  id: string
  verification_type: string
  status: 'pending' | 'approved' | 'rejected'
  submitted_at: string
  submitted_details: { dhiu_id?: string }
}

function DonutStat({
  count,
  total,
  label,
  colorClass,
}: {
  count: number
  total: number
  label: string
  colorClass: string
}) {
  const radius = 22
  const circumference = 2 * Math.PI * radius
  const ratio = total > 0 ? Math.min(1, count / total) : 0
  const dashOffset = circumference - ratio * circumference

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-14 w-14 items-center justify-center">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className="text-slate-100"
          />
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={colorClass}
          />
        </svg>
        <span className="absolute text-sm font-bold text-slate-900">{count}</span>
      </div>
      <span className="mt-1.5 text-[11px] font-medium text-slate-500">{label}</span>
    </div>
  )
}

export function AdminDashboardPage() {
  const { profile } = useAuth()
  const [pendingCount, setPendingCount] = useState(0)
  const [approvedCount, setApprovedCount] = useState(0)
  const [usersCount, setUsersCount] = useState(0)
  const [institutionsCount, setInstitutionsCount] = useState(0)
  const [recent, setRecent] = useState<RecentRecord[]>([])
  const [roleCounts, setRoleCounts] = useState({ hudawi: 0, degree: 0, pg: 0 })
  const [liveOpps, setLiveOpps] = useState<Opportunity[]>([])
  const [liveInsts, setLiveInsts] = useState<Institution[]>([])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let active = true

    async function loadStats() {
      const [
        pendingRes,
        approvedRes,
        usersRes,
        instCountRes,
        recentRes,
        rolesRes,
        opps,
        insts,
      ] = await Promise.all([
        client
          .from('verification_records')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending'),
        client
          .from('verification_records')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'approved'),
        client.from('profiles').select('id', { count: 'exact', head: true }),
        client
          .from('institutions')
          .select('id', { count: 'exact', head: true })
          .eq('verification_status', 'approved'),
        client
          .from('verification_records')
          .select('id,verification_type,status,submitted_at,submitted_details')
          .order('submitted_at', { ascending: false })
          .limit(6),
        client.from('user_roles').select('role'),
        fetchPublishedOpportunities({ limit: 2 }),
        fetchApprovedInstitutions(4),
      ])

      if (!active) return
      setPendingCount(pendingRes.count ?? 0)
      setApprovedCount(approvedRes.count ?? 0)
      setUsersCount(usersRes.count ?? 0)
      setInstitutionsCount(instCountRes.count ?? 0)
      setLiveOpps(opps)
      setLiveInsts(insts)

      const rows = (recentRes.data ?? []) as RecentRecord[]
      setRecent(rows)

      const roleRows = (rolesRes.data ?? []) as { role: string }[]
      setRoleCounts({
        hudawi: roleRows.filter((r) => r.role === 'hudawi').length,
        degree: roleRows.filter((r) => r.role === 'degree_student').length,
        pg: roleRows.filter((r) => r.role === 'pg_student').length,
      })
    }

    void loadStats()
    return () => {
      active = false
    }
  }, [])

  const initials = (profile?.full_name ?? 'AD')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* 1. Top 4 KPI Cards (Responsive) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          to="/secure-admin/verifications"
          className="flex items-center justify-between rounded-2xl bg-edu-600 p-5 text-white shadow-md shadow-edu-600/20 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
            <Clock className="h-6 w-6" />
          </span>
          <div className="text-right">
            <p className="text-xs font-medium text-edu-100">Pending Verifications</p>
            <p className="mt-1 font-display text-3xl font-extrabold">{pendingCount}</p>
          </div>
        </Link>

        <div className="flex items-center justify-between rounded-2xl bg-sky-500 p-5 text-white shadow-md shadow-sky-500/20">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
            <FileCheck2 className="h-6 w-6" />
          </span>
          <div className="text-right">
            <p className="text-xs font-medium text-sky-50">Verified Accounts</p>
            <p className="mt-1 font-display text-3xl font-extrabold">{approvedCount}</p>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-emerald-500 p-5 text-white shadow-md shadow-emerald-500/20">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
            <Users className="h-6 w-6" />
          </span>
          <div className="text-right">
            <p className="text-xs font-medium text-emerald-50">Registered Profiles</p>
            <p className="mt-1 font-display text-3xl font-extrabold">{usersCount}</p>
          </div>
        </div>

        <Link
          to="/secure-admin/institutions"
          className="flex items-center justify-between rounded-2xl bg-amber-500 p-5 text-white shadow-md shadow-amber-500/20 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
            <Building2 className="h-6 w-6" />
          </span>
          <div className="text-right">
            <p className="text-xs font-medium text-amber-50">Approved Institutions</p>
            <p className="mt-1 font-display text-3xl font-extrabold">
              {institutionsCount}
            </p>
          </div>
        </Link>
      </div>

      {/* 2. Main 12-Column Responsive Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Profile + Role Mix + Recent Activities Card */}
        <section className="flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-6 shadow-xs lg:col-span-4">
          <div>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-edu-100 bg-edu-600 font-display text-2xl font-extrabold text-white shadow-sm">
                {initials}
              </div>
              <h2 className="mt-3 font-display text-lg font-bold text-slate-900">
                {profile?.full_name ?? 'DHIU Administrator'}
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {profile?.email ?? 'Platform Administrator'}
              </p>

              <div className="mt-6 grid w-full grid-cols-3 gap-2 border-y border-slate-100 py-5">
                <DonutStat
                  count={roleCounts.hudawi}
                  total={roleCounts.hudawi + roleCounts.degree + roleCounts.pg}
                  label="Hudawi"
                  colorClass="text-edu-600"
                />
                <DonutStat
                  count={roleCounts.degree}
                  total={roleCounts.hudawi + roleCounts.degree + roleCounts.pg}
                  label="IDSEP"
                  colorClass="text-sky-500"
                />
                <DonutStat
                  count={roleCounts.pg}
                  total={roleCounts.hudawi + roleCounts.degree + roleCounts.pg}
                  label="PG"
                  colorClass="text-emerald-500"
                />
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Recent Verification Activity
                </h3>
                <Link
                  to="/secure-admin/verifications"
                  className="text-xs font-semibold text-edu-600 hover:underline"
                >
                  Review
                </Link>
              </div>

              {recent.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-xs text-slate-500">
                  No verification requests submitted yet.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {recent.slice(0, 4).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start gap-3 rounded-2xl border border-slate-100 p-3"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-edu-50 text-edu-600">
                        {item.status === 'approved' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {item.verification_type.replaceAll('_', ' ')} ·{' '}
                          <span className="capitalize">{item.status}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          DHIU ID {item.submitted_details?.dhiu_id ?? 'N/A'} ·{' '}
                          {new Date(item.submitted_at).toLocaleDateString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <Link
            to="/secure-admin/verifications"
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-edu-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-edu-700"
          >
            Open Verification Queue
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>

        {/* Right Analytics Chart + Live Opportunities */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Verification &amp; Opportunity Overview
                </h2>
                <p className="text-xs text-slate-500">
                  Platform verification and publication overview
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-edu-600" />
                  Verifications
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Approved
                </span>
              </div>
            </div>

            <div className="mt-6 overflow-hidden">
              <svg
                viewBox="0 0 640 180"
                className="h-44 w-full"
                role="img"
                aria-label="Verification activity chart"
              >
                <g stroke="#f1f5f9" strokeWidth="1">
                  <line x1="0" y1="35" x2="640" y2="35" />
                  <line x1="0" y1="80" x2="640" y2="80" />
                  <line x1="0" y1="125" x2="640" y2="125" />
                  <line x1="0" y1="165" x2="640" y2="165" />
                </g>
                <path
                  d="M16 115 C 80 40, 140 135, 210 95 C 280 55, 340 50, 410 95 C 480 140, 550 75, 624 105"
                  fill="none"
                  stroke="#1d4ed8"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M16 135 C 90 95, 160 120, 230 110 C 300 100, 360 130, 430 85 C 500 45, 560 130, 624 125"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx="410" cy="95" r="5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="2" />
              </svg>
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Published Opportunities
              </h2>
              <Link
                to="/secure-admin/opportunities"
                className="text-xs font-semibold text-edu-600 hover:underline"
              >
                Review Queue →
              </Link>
            </div>

            {liveOpps.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                No published opportunities yet. Review pending submissions in the Opportunity Queue.
              </div>
            ) : (
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                {liveOpps.map((opp) => (
                  <Link
                    key={opp.id}
                    to={`/opportunities/${opp.slug}`}
                    className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xs transition-all hover:border-edu-200 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500">{opp.institutionName}</p>
                        <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
                          {opp.title}
                        </h3>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Published
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-slate-500">{opp.summary}</p>
                    <div className="mt-4 flex items-center justify-between text-[11px]">
                      <span className="rounded-full bg-edu-50 px-2.5 py-0.5 font-semibold text-edu-700">
                        {OPPORTUNITY_TYPE_LABELS[opp.opportunityType]}
                      </span>
                      <span className="text-slate-500">{opp.location}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* 3. Bottom Partner Institutions Strip */}
      <section>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Approved Partner Institutions
          </h2>
          <Link
            to="/secure-admin/institutions"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Institutions
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {liveInsts.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No approved institutions yet.
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {liveInsts.map((inst) => (
              <Link
                key={inst.id}
                to="/secure-admin/institutions"
                className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-2xs transition-all hover:border-edu-200 hover:shadow-sm"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-edu-50 font-display text-xs font-bold text-edu-700">
                  {inst.shortCode}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">{inst.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{inst.location}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
