import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Compass,
  FileCheck2,
  FileText,
  Globe2,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../../features/auth/AuthContext'
import { supabase } from '../../lib/supabase/client'
import { dashboardPath, type AccountRole } from '../../features/auth/types'
import {
  DASHBOARD_VISIBILITY_EVENT,
  DEFAULT_DASHBOARD_VISIBILITY,
  loadDashboardVisibility,
  resolveDashboardUserKey,
  type DashboardVisibilityConfig,
} from '../../lib/settings/dashboardVisibility'
import { DashboardSearch } from './DashboardSearch'

interface NavItem {
  label: string
  to: string
  icon: typeof Home
  requiresVerification?: boolean
}

const ROLE_NAV: Record<AccountRole, NavItem[]> = {
  hudawi: [
    { label: 'Dashboard', to: '/hudawi/dashboard', icon: Home },
    { label: 'Verification', to: '/hudawi/profile', icon: UserCheck },
    { label: 'Profile Studio', to: '/hudawi/cv', icon: FileCheck2, requiresVerification: true },
    { label: 'Applications', to: '/hudawi/applications', icon: FileText, requiresVerification: true },
    { label: 'Find Jobs', to: '/hudawi/jobs', icon: Briefcase, requiresVerification: true },
    { label: 'Programmes', to: '/hudawi/dora', icon: Compass, requiresVerification: true },
    { label: 'Notifications', to: '/hudawi/notifications', icon: Bell },
  ],
  degree_student: [
    { label: 'Dashboard', to: '/student/dashboard', icon: Home },
    { label: 'Verification', to: '/student/profile', icon: UserCheck },
    { label: 'Applications', to: '/student/applications', icon: FileText, requiresVerification: true },
    { label: 'IDSEP', to: '/student/idsp', icon: Compass, requiresVerification: true },
    { label: 'Academic Exchange', to: '/student/exchange', icon: Globe2, requiresVerification: true },
    { label: 'Notifications', to: '/student/notifications', icon: Bell },
  ],
  pg_student: [
    { label: 'Dashboard', to: '/pg/dashboard', icon: Home },
    { label: 'Verification', to: '/pg/profile', icon: UserCheck },
    { label: 'Applications', to: '/pg/applications', icon: FileText, requiresVerification: true },
    { label: 'Academic Exchange', to: '/pg/exchange', icon: Globe2, requiresVerification: true },
    { label: 'Notifications', to: '/pg/notifications', icon: Bell },
  ],
  institution: [
    { label: 'Dashboard', to: '/organisation/dashboard', icon: Home },
    { label: 'Profile', to: '/organisation/profile', icon: UserCheck },
    { label: 'Opportunities', to: '/organisation/opportunities', icon: Briefcase, requiresVerification: true },
    { label: 'Applications', to: '/organisation/applications', icon: FileText, requiresVerification: true },
    { label: 'Notifications', to: '/organisation/notifications', icon: Bell },
    { label: 'Institutions', to: '/institutions', icon: Building2, requiresVerification: true },
  ],
  admin: [
    { label: 'Dashboard', to: '/secure-admin/dashboard', icon: Home },
    { label: 'Users Verifications', to: '/secure-admin/verifications', icon: ShieldCheck },
    { label: 'Users', to: '/secure-admin/users', icon: Users },
    { label: 'Institution Verifications', to: '/secure-admin/institutions', icon: Building2 },
    { label: 'Opportunities', to: '/secure-admin/opportunities', icon: Briefcase },
    { label: 'Applications', to: '/secure-admin/applications', icon: FileText },
    { label: 'Notifications', to: '/secure-admin/notifications', icon: Bell },
    { label: 'Reports', to: '/secure-admin/reports', icon: BarChart3 },
    { label: 'Audit Logs', to: '/secure-admin/audit-logs', icon: Shield },
    { label: 'Settings', to: '/secure-admin/settings', icon: Settings },
  ],
}

const ROLE_TITLES: Record<AccountRole, string> = {
  hudawi: 'Hudawi Graduate',
  degree_student: 'UG Student',
  pg_student: 'PG Student',
  institution: 'Institution',
  admin: 'DHIU Administrator',
}

export function DashboardLayout() {
  const { session, profile, role, isZahrawiyya, verified } = useAuth()
  const roleTitle = role
    ? isZahrawiyya
      ? 'Zahrawiyya Graduate'
      : ROLE_TITLES[role]
    : 'Dashboard'
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [visibility, setVisibility] = useState<DashboardVisibilityConfig>(
    DEFAULT_DASHBOARD_VISIBILITY,
  )
  const navigate = useNavigate()

  const userId = session?.user.id
  const notificationsPath =
    role === 'hudawi'
      ? '/hudawi/notifications'
      : role === 'degree_student'
        ? '/student/notifications'
        : role === 'pg_student'
          ? '/pg/notifications'
          : role === 'institution'
            ? '/organisation/notifications'
            : '/secure-admin/notifications'

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    let active = true
    function fetchUnread() {
      void client
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', userId)
        .eq('channel', 'in_app')
        .is('read_at', null)
        .then(({ count }) => {
          if (active) setUnreadCount(count ?? 0)
        })
    }
    fetchUnread()
    window.addEventListener('notifications-updated', fetchUnread)
    return () => {
      active = false
      window.removeEventListener('notifications-updated', fetchUnread)
    }
  }, [userId])

  useEffect(() => {
    let active = true
    function fetchVisibility() {
      void loadDashboardVisibility().then((cfg) => {
        if (active) setVisibility(cfg)
      })
    }
    fetchVisibility()
    window.addEventListener(DASHBOARD_VISIBILITY_EVENT, fetchVisibility)
    return () => {
      active = false
      window.removeEventListener(DASHBOARD_VISIBILITY_EVENT, fetchVisibility)
    }
  }, [])

  const dashboardUserKey = resolveDashboardUserKey(role, isZahrawiyya)
  const navItems: NavItem[] = (() => {
    if (!role) return []
    if (!dashboardUserKey) {
      return ROLE_NAV[role].filter((item) => verified || !item.requiresVerification)
    }

    const prefix =
      role === 'hudawi' ? '/hudawi' : role === 'degree_student' ? '/student' : '/pg'
    const userVis = visibility[dashboardUserKey]

    const base: NavItem[] = [
      { label: 'Dashboard', to: `${prefix}/dashboard`, icon: Home },
      { label: 'Verification', to: `${prefix}/profile`, icon: UserCheck },
      ...(role === 'hudawi' || role === 'pg_student'
        ? [
            {
              label: 'Profile Studio',
              to: `${prefix}/cv`,
              icon: FileCheck2,
              requiresVerification: true,
            },
          ]
        : []),
      {
        label: 'Applications',
        to: `${prefix}/applications`,
        icon: FileText,
        requiresVerification: true,
      },
      ...(userVis.job
        ? [
            {
              label: 'Find Jobs',
              to: `${prefix}/jobs`,
              icon: Briefcase,
              requiresVerification: true,
            },
          ]
        : []),
      ...(userVis.idsep
        ? [
            {
              label: 'IDSEP',
              to: `${prefix}/idsp`,
              icon: Compass,
              requiresVerification: true,
            },
          ]
        : []),
      ...(userVis.exchange
        ? [
            {
              label: 'Academic Exchange',
              to: `${prefix}/exchange`,
              icon: Globe2,
              requiresVerification: true,
            },
          ]
        : []),
      ...(userVis.training
        ? [
            {
              label: 'Training Programme',
              to: `${prefix}/dora`,
              icon: Compass,
              requiresVerification: true,
            },
          ]
        : []),
      { label: 'Notifications', to: `${prefix}/notifications`, icon: Bell },
    ]

    return base.filter((item) => verified || !item.requiresVerification)
  })()
  const initials = (profile?.full_name ?? 'DC')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  async function handleSignOut() {
    if (!supabase) return
    setBusy(true)
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-x-hidden overflow-y-auto bg-edu-600 text-white [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-6 py-7">
          <Link to={role ? dashboardPath(role) : '/account'} className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-edu-600 shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-white">
              DHIU Career
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="mt-2 space-y-1.5 pl-4" aria-label="Dashboard navigation">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3.5 rounded-l-full px-5 py-3.5 text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      {/* Bottom Sign Out & Footer */}
      <div className="space-y-4 px-5 pb-6">
        <div className="border-t border-white/15 pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-3 rounded-2xl border border-white/25 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            <span>{busy ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
        <div className="px-1 text-[11px] leading-relaxed text-edu-100/80">
          <p className="font-semibold text-white/90">DHIU Career Connect</p>
          <p>Darul Huda Islamic University</p>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 lg:gap-6 lg:p-5">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 overflow-hidden lg:sticky lg:top-5 lg:block lg:h-[calc(100vh-2.5rem)] lg:rounded-3xl lg:shadow-xl lg:shadow-edu-900/10">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 lg:gap-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-100 bg-white px-4 py-3.5 sm:px-8 lg:rounded-2xl lg:border-0 lg:px-6 lg:shadow-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display text-lg font-extrabold text-slate-900 sm:text-xl">
              {roleTitle}
            </span>
          </div>

          {/* Search Pill (Desktop) */}
          <DashboardSearch items={navItems} />

          {/* User & Notification Pill */}
          <div className="flex items-center gap-3">
            <Link
              to={notificationsPath}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-edu-50 hover:text-edu-600"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-edu-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-full border border-slate-100 bg-white py-1 pl-1 pr-3 shadow-2xs transition-colors hover:border-edu-200 hover:bg-slate-50"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-edu-600 text-xs font-bold text-white">
                  {initials}
                </span>
                <div className="hidden text-left leading-tight sm:block">
                  <p className="text-xs font-bold text-slate-900">
                    {profile?.full_name ?? 'Member'}
                  </p>
                  <p className="text-[10px] font-medium text-slate-500">
                    {role ? roleTitle : ''}
                  </p>
                </div>
              </button>

              {accountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAccountMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-slate-100 bg-white p-2 shadow-xl">
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {profile?.full_name ?? 'Member'}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {profile?.email ?? ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setAccountMenuOpen(false)
                        void handleSignOut()
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{busy ? 'Signing out…' : 'Sign out'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-8 lg:p-2">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
