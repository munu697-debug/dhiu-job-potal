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

interface ChartDay {
  label: string
  submitted: number
  approved: number
}

function buildSmoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

function buildAreaPath(pts: { x: number; y: number }[], baselineY: number): string {
  if (pts.length === 0) return ''
  const line = buildSmoothPath(pts)
  return `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baselineY} L ${pts[0].x.toFixed(1)} ${baselineY} Z`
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
  const [thisWeekDays, setThisWeekDays] = useState<ChartDay[]>([])
  const [lastWeekDays, setLastWeekDays] = useState<ChartDay[]>([])
  const [chartPeriod, setChartPeriod] = useState<'this_week' | 'last_week'>('this_week')
  const [showSubmittedLine, setShowSubmittedLine] = useState(true)
  const [showApprovedLine, setShowApprovedLine] = useState(true)
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let active = true

    async function loadStats() {
      const twoWeeksAgo = new Date()
      twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 13)
      twoWeeksAgo.setHours(0, 0, 0, 0)

      const [
        pendingRes,
        approvedRes,
        usersRes,
        instCountRes,
        recentRes,
        chartRecordsRes,
        hudawiCountRes,
        degreeCountRes,
        pgCountRes,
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
        client
          .from('verification_records')
          .select('status,submitted_at')
          .gte('submitted_at', twoWeeksAgo.toISOString()),
        client
          .from('user_roles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'hudawi'),
        client
          .from('user_roles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'degree_student'),
        client
          .from('user_roles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'pg_student'),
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

      setRoleCounts({
        hudawi: hudawiCountRes.count ?? 0,
        degree: degreeCountRes.count ?? 0,
        pg: pgCountRes.count ?? 0,
      })

      const chartRows = (chartRecordsRes.data ?? []) as {
        status: string
        submitted_at: string
      }[]

      function buildWeekBuckets(startOffsetDays: number): ChartDay[] {
        const buckets: { label: string; key: string; submitted: number; approved: number }[] = []
        for (let i = startOffsetDays + 6; i >= startOffsetDays; i--) {
          const d = new Date()
          d.setDate(d.getDate() - i)
          const key = d.toISOString().slice(0, 10)
          const label = d.toLocaleDateString(undefined, { weekday: 'short' })
          buckets.push({ label, key, submitted: 0, approved: 0 })
        }
        for (const r of chartRows) {
          const key = r.submitted_at.slice(0, 10)
          const bucket = buckets.find((b) => b.key === key)
          if (bucket) {
            bucket.submitted += 1
            if (r.status === 'approved') bucket.approved += 1
          }
        }
        return buckets.map(({ label, submitted, approved }) => ({
          label,
          submitted,
          approved,
        }))
      }

      setThisWeekDays(buildWeekBuckets(0))
      setLastWeekDays(buildWeekBuckets(7))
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
            {(() => {
              const activeDays =
                chartPeriod === 'this_week' ? thisWeekDays : lastWeekDays
              const weekVerifications = activeDays.reduce(
                (sum, d) => sum + d.submitted,
                0,
              )
              const weekApproved = activeDays.reduce(
                (sum, d) => sum + d.approved,
                0,
              )
              const approvalRate =
                weekVerifications > 0
                  ? Math.round((weekApproved / weekVerifications) * 100)
                  : 0

              const rawMax = Math.max(
                4,
                ...activeDays.map((d) => Math.max(d.submitted, d.approved)),
              )
              const yMax = Math.ceil(rawMax / 4) * 4
              const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax]

              const leftPad = 36
              const rightPad = 20
              const topPad = 16
              const bottomY = 175
              const chartH = bottomY - topPad
              const stepX =
                activeDays.length > 1
                  ? (640 - leftPad - rightPad) / (activeDays.length - 1)
                  : 0

              const submittedPts = activeDays.map((d, i) => ({
                x: leftPad + i * stepX,
                y: bottomY - (d.submitted / yMax) * chartH,
              }))
              const approvedPts = activeDays.map((d, i) => ({
                x: leftPad + i * stepX,
                y: bottomY - (d.approved / yMax) * chartH,
              }))

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Verification &amp; Opportunity Overview
                      </h2>
                    </div>
                    <div className="inline-flex items-center rounded-2xl bg-slate-100 p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setChartPeriod('this_week')}
                        className={`rounded-xl px-3.5 py-1.5 transition-colors ${
                          chartPeriod === 'this_week'
                            ? 'bg-white text-edu-600 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        This week
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartPeriod('last_week')}
                        className={`rounded-xl px-3.5 py-1.5 transition-colors ${
                          chartPeriod === 'last_week'
                            ? 'bg-white text-edu-600 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Last week
                      </button>
                    </div>
                  </div>

                  {/* 3 Summary Stat Cards */}
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setShowSubmittedLine((prev) => !prev)}
                      className={`rounded-2xl border p-4 text-left transition-all ${
                        showSubmittedLine
                          ? 'border-slate-200/80 bg-slate-50/50 hover:border-edu-200'
                          : 'border-slate-100 bg-white opacity-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <span className="h-2.5 w-2.5 rounded-full bg-edu-600" />
                        Verifications
                      </span>
                      <p className="mt-1.5 font-display text-2xl font-extrabold text-slate-900">
                        {weekVerifications}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowApprovedLine((prev) => !prev)}
                      className={`rounded-2xl border p-4 text-left transition-all ${
                        showApprovedLine
                          ? 'border-slate-200/80 bg-slate-50/50 hover:border-emerald-200'
                          : 'border-slate-100 bg-white opacity-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        Approved
                      </span>
                      <p className="mt-1.5 font-display text-2xl font-extrabold text-slate-900">
                        {weekApproved}
                      </p>
                    </button>

                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
                      <span className="text-xs font-medium text-slate-500">
                        Approval rate
                      </span>
                      <p className="mt-1.5 font-display text-2xl font-extrabold text-slate-900">
                        {approvalRate}%
                      </p>
                    </div>
                  </div>

                  {/* Smooth Dual-Area SVG Chart */}
                  <div
                    className="relative mt-6"
                    onMouseLeave={() => setHoveredDayIndex(null)}
                  >
                    <svg
                      viewBox="0 0 640 205"
                      className="h-52 w-full overflow-visible"
                      role="img"
                      aria-label="Verification and opportunity overview chart"
                    >
                      <defs>
                        <linearGradient id="verifGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#7A2FEA" stopOpacity="0.22" />
                          <stop offset="100%" stopColor="#7A2FEA" stopOpacity="0.01" />
                        </linearGradient>
                        <linearGradient id="approvedGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                          <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                        </linearGradient>
                      </defs>

                      {/* Y-axis ticks & dashed gridlines */}
                      {yTicks.map((tick) => {
                        const y = bottomY - (tick / yMax) * chartH
                        return (
                          <g key={tick}>
                            <line
                              x1={leftPad}
                              y1={y}
                              x2={640 - rightPad}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeWidth="1"
                              strokeDasharray={tick === 0 ? undefined : '4 4'}
                            />
                            <text
                              x={leftPad - 10}
                              y={y + 4}
                              textAnchor="end"
                              fontSize="11"
                              fill="#94a3b8"
                            >
                              {Math.round(tick)}
                            </text>
                          </g>
                        )
                      })}

                      {activeDays.length > 0 && (
                        <>
                          {showSubmittedLine && (
                            <>
                              <path
                                d={buildAreaPath(submittedPts, bottomY)}
                                fill="url(#verifGrad)"
                              />
                              <path
                                d={buildSmoothPath(submittedPts)}
                                fill="none"
                                stroke="#7A2FEA"
                                strokeWidth="3"
                                strokeLinecap="round"
                              />
                            </>
                          )}

                          {showApprovedLine && (
                            <>
                              <path
                                d={buildAreaPath(approvedPts, bottomY)}
                                fill="url(#approvedGrad)"
                              />
                              <path
                                d={buildSmoothPath(approvedPts)}
                                fill="none"
                                stroke="#10b981"
                                strokeWidth="3"
                                strokeLinecap="round"
                              />
                            </>
                          )}

                          {/* Vertical hover guideline */}
                          {hoveredDayIndex !== null && activeDays[hoveredDayIndex] && (
                            <line
                              x1={leftPad + hoveredDayIndex * stepX}
                              y1={topPad}
                              x2={leftPad + hoveredDayIndex * stepX}
                              y2={bottomY}
                              stroke="#cbd5e1"
                              strokeWidth="1.5"
                              strokeDasharray="4 4"
                            />
                          )}

                          {activeDays.map((d, i) => {
                            const x = leftPad + i * stepX
                            const isHovered = hoveredDayIndex === i
                            return (
                              <g key={d.label + i}>
                                {isHovered && showSubmittedLine && (
                                  <circle
                                    cx={submittedPts[i].x}
                                    cy={submittedPts[i].y}
                                    r="5"
                                    fill="#ffffff"
                                    stroke="#7A2FEA"
                                    strokeWidth="3"
                                  />
                                )}
                                {isHovered && showApprovedLine && (
                                  <circle
                                    cx={approvedPts[i].x}
                                    cy={approvedPts[i].y}
                                    r="5"
                                    fill="#ffffff"
                                    stroke="#10b981"
                                    strokeWidth="3"
                                  />
                                )}
                                <text
                                  x={x}
                                  y="198"
                                  textAnchor="middle"
                                  fontSize="11"
                                  fontWeight={isHovered ? '700' : '400'}
                                  fill={isHovered ? '#0f172a' : '#94a3b8'}
                                >
                                  {d.label}
                                </text>
                                <rect
                                  x={x - stepX / 2}
                                  y={topPad}
                                  width={Math.max(40, stepX)}
                                  height={bottomY - topPad + 24}
                                  fill="transparent"
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredDayIndex(i)}
                                />
                              </g>
                            )
                          })}
                        </>
                      )}
                    </svg>

                    {/* Floating Hover Tooltip */}
                    {hoveredDayIndex !== null && activeDays[hoveredDayIndex] && (
                      <div
                        className="pointer-events-none absolute top-2 z-20 min-w-40 -translate-x-1/2 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-xl shadow-slate-900/10 transition-all duration-150"
                        style={{
                          left: `${Math.min(
                            86,
                            Math.max(
                              14,
                              ((leftPad + hoveredDayIndex * stepX) / 640) * 100,
                            ),
                          )}%`,
                        }}
                      >
                        <p className="text-xs font-bold text-slate-900">
                          {activeDays[hoveredDayIndex].label}
                        </p>
                        <div className="mt-2 space-y-1 text-xs">
                          {showSubmittedLine && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-600">
                                <span className="h-2 w-2 rounded-full bg-edu-600" />
                                Verifications
                              </span>
                              <span className="font-bold text-slate-900">
                                {activeDays[hoveredDayIndex].submitted}
                              </span>
                            </div>
                          )}
                          {showApprovedLine && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-600">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                Approved
                              </span>
                              <span className="font-bold text-slate-900">
                                {activeDays[hoveredDayIndex].approved}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="mt-2 text-[11px] text-slate-400">
                    Tap a card above to show or hide a line.
                  </p>
                </>
              )
            })()}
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
