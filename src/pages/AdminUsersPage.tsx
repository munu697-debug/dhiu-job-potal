import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightLeft, Clock, Download, MoreVertical, Search, ShieldAlert, Trash2, UserCheck, Users } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthContext'
import { openSignedDocument } from '../services/documents/documentService'
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal'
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
  uploaded_cv?: { id: string; original_filename: string } | null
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
  let portfolio =
    user.role === 'hudawi' || user.role === 'pg_student'
      ? (user.unified_cv ?? null)
      : null
  if (!portfolio && (user.role === 'hudawi' || user.role === 'pg_student')) {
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
    ...(user.role === 'hudawi' || user.role === 'pg_student'
      ? unifiedCvToExportSections(portfolio)
      : []),
  ]
}

export function AdminUsersPage() {
  const { profile } = useAuth()
  const currentUserId = profile?.id ?? null
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow[] | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null)
  const [nextRole, setNextRole] = useState<'hudawi' | 'pg_student' | 'degree_student'>('hudawi')
  const [gradYearInput, setGradYearInput] = useState(String(new Date().getFullYear()))
  const [changingRole, setChangingRole] = useState(false)
  const [openMenu, setOpenMenu] = useState<{
    user: AdminUserRow
    top?: number
    bottom?: number
    right: number
  } | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const [profilesRes, rolesRes, hudawiRes, studentRes, instMemberRes, cvDocsRes] = await Promise.all([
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
        .select('user_id,dhiu_id,programme,department,academic_year,verification_status,unified_cv'),
      supabase
        .from('institution_members')
        .select('user_id,institutions(verification_status)'),
      supabase
        .from('documents')
        .select('id,owner_id,original_filename')
        .eq('document_type', 'cv')
        .eq('upload_status', 'uploaded')
        .order('created_at', { ascending: false }),
    ])

    if (profilesRes.error || rolesRes.error || hudawiRes.error) {
      setError(
        profilesRes.error?.message ??
          rolesRes.error?.message ??
          hudawiRes.error?.message ??
          'Failed to load users',
      )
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
    const cvDocMap = new Map<string, { id: string; original_filename: string }>()
    for (const doc of cvDocsRes.data ?? []) {
      const uid = doc.owner_id as string
      if (!cvDocMap.has(uid)) {
        cvDocMap.set(uid, {
          id: doc.id as string,
          original_filename: doc.original_filename as string,
        })
      }
    }

    const merged: AdminUserRow[] = (profilesRes.data ?? []).map((p) => {
      const role = roleMap.get(p.id) ?? 'unknown'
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
        role,
        dhiu_id: h?.dhiu_id ?? s?.dhiu_id,
        programme: h?.programme ?? s?.programme,
        academic_detail: h
          ? `Graduation ${h.graduation_year}`
          : s
            ? `${s.department} · ${s.academic_year}`
            : undefined,
        verification_status: h?.verification_status ?? s?.verification_status ?? instVerif,
        unified_cv:
          ((h?.unified_cv ?? s?.unified_cv) as UnifiedCvProfile | null | undefined) ?? null,
        uploaded_cv:
          role === 'hudawi' || role === 'pg_student' ? (cvDocMap.get(p.id) ?? null) : null,
      }
    })
    setUsers(merged)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  useEffect(() => {
    if (!openMenu) return
    function closeMenu() {
      setOpenMenu(null)
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenMenu(null)
    }
    window.addEventListener('mousedown', closeMenu)
    window.addEventListener('scroll', closeMenu, true)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', closeMenu)
      window.removeEventListener('scroll', closeMenu, true)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [openMenu])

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

  async function confirmDeleteUsers() {
    if (!supabase || !deleteTarget || deleteTarget.length === 0) return
    setDeleting(true)
    setError('')
    setMessage('')
    const ids = deleteTarget.map((u) => u.id)
    const { error: rpcError } = await supabase.rpc('admin_delete_users', {
      p_user_ids: ids,
    })
    if (rpcError) {
      setError(rpcError.message)
    } else {
      setMessage(
        ids.length === 1
          ? `Deleted ${deleteTarget[0].full_name}.`
          : `Deleted ${ids.length} selected users.`,
      )
      setSelectedIds((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => next.delete(id))
        return next
      })
      await reload()
    }
    setDeleting(false)
    setDeleteTarget(null)
  }

  async function confirmChangeRole() {
    if (!supabase || !roleTarget) return
    setChangingRole(true)
    setError('')
    setMessage('')
    const parsedYear = Number(gradYearInput)
    const { error: rpcError } = await supabase.rpc('admin_change_user_role', {
      p_user_id: roleTarget.id,
      p_new_role: nextRole,
      p_graduation_year:
        nextRole === 'hudawi' && parsedYear >= 1950 && parsedYear <= 2100 ? parsedYear : null,
    })
    if (rpcError) {
      setError(rpcError.message)
    } else {
      setMessage(
        `${roleTarget.full_name} converted to ${ROLE_DISPLAY[nextRole] ?? nextRole}.`,
      )
      setRoleTarget(null)
      await reload()
    }
    setChangingRole(false)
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

  const selectableFiltered = filtered.filter((u) => u.id !== currentUserId)
  const allFilteredSelected =
    selectableFiltered.length > 0 &&
    selectableFiltered.every((u) => selectedIds.has(u.id))
  const selectedUsers = users.filter((u) => selectedIds.has(u.id))

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        selectableFiltered.forEach((u) => next.delete(u.id))
      } else {
        selectableFiltered.forEach((u) => next.add(u.id))
      }
      return next
    })
  }

  function toggleSelectOne(id: string) {
    if (id === currentUserId) return
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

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

      {selectedUsers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edu-200 bg-edu-50/80 px-4 py-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-edu-600 px-2 text-xs font-bold text-white">
              {selectedUsers.length}
            </span>
            <span className="text-xs font-semibold text-slate-800">
              {selectedUsers.length === 1 ? '1 user selected' : `${selectedUsers.length} users selected`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(selectedUsers)}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected
            </button>
          </div>
        </div>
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
                <th className="w-10 px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    disabled={selectableFiltered.length === 0}
                    onChange={toggleSelectAll}
                    aria-label="Select all users"
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-edu-600 disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </th>
                <th className="px-5 py-3.5">Name</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Export</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((user) => {
                const isSelf = user.id === currentUserId
                const isSelected = selectedIds.has(user.id)
                return (
                <tr
                  key={user.id}
                  className={isSelected ? 'bg-edu-50/40 hover:bg-edu-50/60' : 'hover:bg-slate-50/50'}
                >
                  <td className="px-4 py-3.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isSelf}
                      onChange={() => toggleSelectOne(user.id)}
                      aria-label={`Select ${user.full_name}`}
                      title={isSelf ? 'You cannot delete your own active session' : `Select ${user.full_name}`}
                      className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-edu-600 disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-1.5">
                      <p className="font-semibold text-slate-900">{user.full_name}</p>
                      {isSelf && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          You
                        </span>
                      )}
                    </div>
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ExportButtons
                        compact
                        filename={`user-${user.full_name}`}
                        title={`User Details — ${user.full_name}`}
                        subtitle={user.email}
                        sections={() => userToSections(user)}
                        cvExport={() => {
                          if (user.role !== 'hudawi' && user.role !== 'pg_student') return null
                          let portfolio = user.unified_cv ?? null
                          if (!portfolio) {
                            try {
                              const raw = localStorage.getItem(getUnifiedCvStorageKey(user.id))
                              if (raw) portfolio = JSON.parse(raw) as UnifiedCvProfile
                            } catch {
                              // ignore storage errors
                            }
                          }
                          return portfolio
                            ? {
                                cv: portfolio,
                                dhiuId: user.dhiu_id,
                                graduationYear: user.academic_detail,
                                verified:
                                  user.verification_status === 'approved' ||
                                  user.verification_status === 'verified',
                              }
                            : null
                        }}
                      />
                      {(user.role === 'hudawi' || user.role === 'pg_student') && user.uploaded_cv && (
                        <button
                          type="button"
                          onClick={() =>
                            void openSignedDocument(user.uploaded_cv!.id).catch((err: unknown) =>
                              setError(
                                err instanceof Error ? err.message : 'Could not open uploaded CV.',
                              ),
                            )
                          }
                          title={user.uploaded_cv.original_filename}
                          className="inline-flex items-center gap-1 rounded-full border border-edu-200 bg-edu-50 px-2.5 py-1 text-[11px] font-semibold text-edu-700 hover:bg-edu-100"
                        >
                          <Download className="h-3 w-3" />
                          <span>Uploaded CV</span>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={busyId !== null || deleting}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        if (openMenu?.user.id === user.id) {
                          setOpenMenu(null)
                          return
                        }
                        const rect = e.currentTarget.getBoundingClientRect()
                        const openUp = window.innerHeight - rect.bottom < 140
                        setOpenMenu({
                          user,
                          top: openUp ? undefined : rect.bottom + 6,
                          bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
                          right: window.innerWidth - rect.right,
                        })
                      }}
                      aria-label={`Actions for ${user.full_name}`}
                      aria-expanded={openMenu?.user.id === user.id}
                      aria-haspopup="menu"
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
                        openMenu?.user.id === user.id
                          ? 'border-edu-200 bg-edu-50 text-edu-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                      }`}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {openMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            top: openMenu.top,
            bottom: openMenu.bottom,
            right: openMenu.right,
          }}
          className="fixed z-40 w-48 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5"
        >
          {openMenu.user.role !== 'admin' && openMenu.user.role !== 'institution' && (
            <button
              type="button"
              role="menuitem"
              disabled={busyId !== null || deleting || changingRole}
              onClick={() => {
                const target = openMenu.user
                setOpenMenu(null)
                setRoleTarget(target)
                setNextRole(target.role === 'pg_student' ? 'hudawi' : 'pg_student')
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-edu-700 transition-colors hover:bg-edu-50 disabled:opacity-50"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {openMenu.user.role === 'pg_student' ? 'Convert to Hudawi / Role' : 'Change Role'}
            </button>
          )}
          {openMenu.user.role !== 'admin' && (
            <button
              type="button"
              role="menuitem"
              disabled={busyId !== null || deleting}
              onClick={() => {
                const target = openMenu.user
                setOpenMenu(null)
                void toggleStatus(target)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors disabled:opacity-50 ${
                openMenu.user.account_status === 'active'
                  ? 'text-amber-700 hover:bg-amber-50'
                  : 'text-edu-700 hover:bg-edu-50'
              }`}
            >
              {openMenu.user.account_status === 'active' ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Suspend
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  Reactivate
                </>
              )}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={openMenu.user.id === currentUserId || busyId !== null || deleting}
            onClick={() => {
              const target = openMenu.user
              setOpenMenu(null)
              setDeleteTarget([target])
            }}
            title={
              openMenu.user.id === currentUserId
                ? 'You cannot delete your own active account'
                : `Delete ${openMenu.user.full_name}`
            }
            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-2.5">
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </span>
            {openMenu.user.id === currentUserId && (
              <span className="text-[10px] font-medium text-slate-400">You</span>
            )}
          </button>
        </div>
      )}

      {roleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => !changingRole && setRoleTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-slate-900">
              Change / Convert User Role
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Convert <strong>{roleTarget.full_name}</strong> ({ROLE_DISPLAY[roleTarget.role] ?? roleTarget.role}) to another applicant role. Converting to Hudawi grants full Hudawi features and preserves their verification &amp; Unified CV.
            </p>

            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Target Role
                <select
                  value={nextRole}
                  onChange={(e) =>
                    setNextRole(e.target.value as 'hudawi' | 'pg_student' | 'degree_student')
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-edu-600 focus:outline-none"
                >
                  <option value="hudawi">Hudawi (Graduate)</option>
                  <option value="pg_student">PG Student</option>
                  <option value="degree_student">UG Student</option>
                </select>
              </label>

              {nextRole === 'hudawi' && (
                <label className="block text-xs font-semibold text-slate-700">
                  Graduation Year
                  <input
                    type="number"
                    min={1950}
                    max={2100}
                    value={gradYearInput}
                    onChange={(e) => setGradYearInput(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-edu-600 focus:outline-none"
                  />
                </label>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={changingRole}
                onClick={() => setRoleTarget(null)}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={changingRole || nextRole === roleTarget.role}
                onClick={() => void confirmChangeRole()}
                className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
              >
                {changingRole ? 'Converting…' : 'Confirm Conversion'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={
          deleteTarget && deleteTarget.length > 1
            ? `Delete ${deleteTarget.length} Users?`
            : 'Delete User?'
        }
        description={
          deleteTarget?.some((u) => u.role === 'admin')
            ? 'This will permanently delete the selected account(s) — including Administrator access — along with their profile and associated records.'
            : 'This will permanently delete the selected user account(s), profile data, and associated records.'
        }
        items={
          deleteTarget?.map(
            (u) => `${u.full_name} (${ROLE_DISPLAY[u.role] ?? u.role}) — ${u.email}`,
          ) ?? []
        }
        confirmLabel={
          deleteTarget && deleteTarget.length > 1
            ? `Delete ${deleteTarget.length} Users`
            : 'Delete User'
        }
        busy={deleting}
        onConfirm={() => void confirmDeleteUsers()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
