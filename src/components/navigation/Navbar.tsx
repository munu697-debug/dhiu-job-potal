import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { GraduationCap, Menu, X } from 'lucide-react'
import { useAuth } from '../../features/auth/AuthContext'
import { dashboardPath } from '../../features/auth/types'

const NAV_ITEMS = [
  { label: 'Find Jobs', to: '/jobs' },
  { label: 'Academic Exchange', to: '/academic-exchange' },
  { label: 'IDSEP', to: '/dora' },
  { label: 'Programmes', to: '/programmes' },
  { label: 'Institutions', to: '/institutions' },
]

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { session, role } = useAuth()
  const logoTarget = role ? dashboardPath(role) : session ? '/account' : '/'

  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to={logoTarget} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-edu-600 text-white shadow-sm shadow-edu-600/20">
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="block font-display text-base font-bold tracking-tight text-edu-900">
              DHIU Career Connect
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              Darul Huda Islamic University
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-edu-50 text-edu-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-edu-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Auth Actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <Link
            to={session ? '/account' : '/login'}
            className="rounded-full px-4 py-2 text-sm font-semibold text-edu-900 transition-colors hover:bg-slate-100"
          >
            {session ? 'My account' : 'Login'}
          </Link>
          {!session && <Link
            to="/register"
            className="rounded-full bg-edu-600 px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-edu-600/20 transition-all hover:bg-edu-700"
          >
            Register
          </Link>}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-xl p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-100 bg-white px-4 pb-5 pt-3 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-edu-50 text-edu-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            <Link
              to={session ? '/account' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="rounded-full border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-edu-900 hover:bg-slate-50"
            >
              {session ? 'My account' : 'Login'}
            </Link>
            {!session && <Link
              to="/register"
              onClick={() => setMobileOpen(false)}
              className="rounded-full bg-edu-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-edu-700"
            >
              Register
            </Link>}
          </div>
        </div>
      )}
    </header>
  )
}
