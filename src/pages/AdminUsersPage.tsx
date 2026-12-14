import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Search, ShieldAlert, UserCheck, Users } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { ExportButtons } from '../components/common/ExportButtons'
import { StatRingCard } from '../components/dashboard/StatRingCard'
import type { ExportSection } from '../lib/utils/exportDetails'
import { unifiedCvToExportSections } from '../lib/utils/unifiedCvExport'
import { getUnifiedCvStorageKey } from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'

interface AdminUserRow {
  id: string
  full_name: string
  email: string
  phone: string | null
  account_status: 'active' | 'suspended'
  created_at: string
  role: string
  dhiu_id?: string
  programme?: string
  academic_detail?: string
  verification_status?: string
  unified_cv?: UnifiedCvProfile | null
}

const ROLE_DISPLAY: Record<string, string> = {
  hudawi: 'Hudawi',
  degree_student: 'UG Student',
  pg_student: 'PG Student',
  institution: 'Institution',
  admin: 'Admin',
}

type UserDisplayStatus = 'active' | 'pending' | 'rejected' | 'suspended' | 'not_submitted'

function getUserDisplayStatus(user: AdminUserRow): UserDisplayStatus {
  if (user.account_status === 'suspended') return 'suspended'
  if (user.role === 'admin' || user.verification_status === 'approved') return 'active'
  if (user.verification_status === 'pending') return 'pending'
  if (user.verification_status === 'rejected') return 'rejected'
  return 'not_submitted'
}

function userToSections(user: AdminUserRow): ExportSection[] {
  const fields = [
    { label: 'Full Name', value: user.full_name },
    { label: 'Email', value: user.email },
    { label: 'Phone', value: user.phone ?? 'Not provided' },
    { label: 'Role', value: ROLE_DISPLAY[user.role] ?? user.role.replace('_', ' ') },
    { label: 'Account Status', value: user.account_status },
    { label: 'Registered On', value: new Date(user.created_at).toLocaleString() },
  ]
  if (user.dhiu_id) {
    fields.push(
      { label: 'DHIU ID', value: user.dhiu_id },
      { label: 'Programme', value: user.programme ?? '—' },
      { label: 'Academic / Graduation', value: user.academic_detail ?? '—' },
      { label: 'Verification Status', value: user.verification_status ?? 'pending' },
    )
  }
  let portfolio = user.unified_cv ?? null
  if (!portfolio && user.role === 'hudawi') {
    try {
      const raw = localStorage.getItem(getUnifiedCvStorageKey(user.id))
      if (raw) portfolio = JSON.parse(raw) as UnifiedCvProfile
    } catch {
      // ignore storage errors
    }
  }
  return [
    {
      heading: `${user.full_name} (${ROLE_DISPLAY[user.role] ?? user.role.replace('_', ' ')})`,
      fields,
    },
    ...unifiedCvToExportSections(portfolio),
  ]
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const [profilesRes, rolesRes, hudawiRes, studentRes, instMemberRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id,full_name,email,phone,account_status,created_at')
        .order('created_at', { ascending: false }),
      supabase.from('user_roles').select('user_id,role'),
      supabase
        .from('hudawi_profiles')
        .select('user_id,dhiu_id,programme,graduation_year,verification_status,unified_cv'),
      supabase
        .from('student_profiles')
        .select('user_id,dhiu_id,programme,department,academic_year,verification_status'),
      supabase
        .from('institution_members')
        .select('user_id,institutions(verification_status)'),
    ])

    if (profilesRes.error || rolesRes.error) {
      setError(profilesRes.error?.message ?? rolesRes.error?.message ?? 'Failed to load users')
      setLoading(false)
      return
    }

    const roleMap = new Map(
      (rolesRes.data ?? []).map((r) => [r.user_id as string, r.role as string]),
    )
    const hudawiMap = new Map((hudawiRes.data ?? []).map((h) => [h.user_id as string, h]))
    const studentMap = new Map((studentRes.data ?? []).map((s) => [s.user_id as string, s]))
    const instMap = new Map(
      (instMemberRes.data ?? []).map((m) => [
        m.user_id as string,
        (m.institutions as { verification_status?: string } | null)?.verification_status,
      ]),
    )

    const merged: AdminUserRow[] = (profilesRes.data ?? []).map((p) => {
      const h = hudawiMap.get(p.id)
      const s = studentMap.get(p.id)
      const instVerif = instMap.get(p.id)
      return {
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        phone: p.phone,
        account_status: p.account_status as 'active' | 'suspended',
        created_at: p.created_at,
        role: roleMap.get(p.id) ?? 'unknown',
        dhiu_id: h?.dhiu_id ?? s?.dhiu_id,
        programme: h?.programme ?? s?.programme,
        academic_detail: h
          ? `Graduation ${h.graduation_year}`
          : s
            ? `${s.department} · ${s.academic_year}`
            : undefined,
        verification_status: h?.verification_status ?? s?.verification_status ?? instVerif,
        unified_cv: (h?.unified_cv as UnifiedCvProfile | null | undefined) ?? null,
      }
    })
    setUsers(merged)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function toggleStatus(user: AdminUserRow) {
    if (!supabase) return
    const nextStatus = user.account_status === 'active' ? 'suspended' : 'active'
    setBusyId(user.id)
    setError('')
    setMessage('')
    const { error: rpcError } = await supabase.rpc('admin_set_account_status', {
      p_user_id: user.id,
      p_status: nextStatus,
      p_reason:
        nextStatus === 'suspended'
          ? 'Suspended by DHIU administrator'
          : 'Reactivated by DHIU administrator',
    })
    if (rpcError) setError(rpcError.message)
    else {
      setMessage(`${user.full_name} is now ${nextStatus}.`)
      await reload()
    }
    setBusyId(null)
  }

  const q = query.trim().toLowerCase()
  const filtered = users.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter
    const matchesQ =
      !q ||
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    return matchesRole && matchesQ
  })

  const totalUsers = users.length
  const activeUsers = users.filter((u) => getUserDisplayStatus(u) === 'active').length
  const notVerifiedUsers = users.filter((u) => getUserDisplayStatus(u) === 'not_submitted').length
  const pendingUsers = users.filter((u) => getUserDisplayStatus(u) === 'pending').length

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
            User Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            View registered Hudawis, Degree &amp; PG students, institutions, and download full or individual reports.
          </p>
        </div>

        {filtered.length > 0 && (
          <ExportButtons
            filename="dhiu-users-full-report"
            title="Registered Users Directory"
            subtitle={`${filtered.length} user(s)`}
            sections={() => filtered.flatMap(userToSections)}
          />
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatRingCard
          title="Total Users"
          value={totalUsers}
          total={totalUsers}
          subtitle="registered"
          icon={Users}
        />
        <StatRingCard
          title="Active Users"
          value={activeUsers}
          total={totalUsers}
          subtitle="verified & active"
          icon={UserCheck}
          highlighted
        />
        <StatRingCard
          title="Not Verified"
          value={notVerifiedUsers}
          total={totalUsers}
          subtitle="not submitted"
          icon={ShieldAlert}
        />
        <StatRingCard
          title="Pending"
          value={pendingUsers}
          total={totalUsers}
          subtitle="awaiting review"
          icon={Clock}
        />
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-xs sm:grid-cols-12">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 sm:col-span-8">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-4"
          aria-label="Filter by role"
        >
          <option value="all">All Roles</option>
          <option value="hudawi">Hudawi</option>
          <option value="degree_student">UG Student</option>
          <option value="pg_student">PG Student</option>
          <option value="institution">Institution</option>
          <option value="admin">Admin</option>
        </select>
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
          Loading users…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <Users className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2">No matching users found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Name</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Export</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/50">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{user.full_name}</p>
                    {user.dhiu_id && (
                      <p className="text-[11px] text-slate-500">
                        DHIU ID: {user.dhiu_id}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{user.email}</td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-xs font-semibold text-edu-700">
                      {ROLE_DISPLAY[user.role] ?? user.role.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    {(() => {
                      const displayStatus = getUserDisplayStatus(user)
                      const label =
                        displayStatus === 'not_submitted' ? 'Not Verified' : displayStatus
                      return (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            displayStatus === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : displayStatus === 'pending'
                                ? 'bg-amber-50 text-amber-800'
                                : displayStatus === 'not_submitted'
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {displayStatus === 'active' ? (
                            <UserCheck className="h-3 w-3" />
                          ) : displayStatus === 'pending' ? (
                            <Clock className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          {label}
                        </span>
                      )
                    })()}
                  </td>
                  <td className="px-5 py-3.5">
                    <ExportButtons
                      compact
                      filename={`user-${user.full_name}`}
                      title={`User Details — ${user.full_name}`}
                      subtitle={user.email}
                      sections={() => userToSections(user)}
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {user.role !== 'admin' && (
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void toggleStatus(user)}
                        className={`rounded-full px-3.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                          user.account_status === 'active'
                            ? 'border border-red-200 text-red-700 hover:bg-red-50'
                            : 'bg-edu-600 text-white hover:bg-edu-700'
                        }`}
                      >
                        {user.account_status === 'active' ? 'Suspend' : 'Reactivate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
