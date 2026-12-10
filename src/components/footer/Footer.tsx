import { Link } from 'react-router-dom'
import { GraduationCap, Mail, MapPin, ShieldCheck } from 'lucide-react'

export function Footer() {
  return (
    <footer className="border-t border-slate-100 bg-slate-50/70">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-edu-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="font-display text-base font-bold text-edu-900">
                DHIU Career Connect
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-600">
              Centralised career, academic exchange, DORA, and internship platform connecting Darul Huda Islamic University graduates, students, and verified institutions.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-edu-50 px-3 py-1 text-xs font-medium text-edu-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified Institutional Network
            </div>
          </div>

          {/* Opportunities */}
          <div>
            <h3 className="font-display text-sm font-bold text-edu-900">
              Opportunities
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/jobs" className="hover:text-edu-600">
                  Find Jobs (Hudawis)
                </Link>
              </li>
              <li>
                <Link to="/academic-exchange" className="hover:text-edu-600">
                  Academic Exchange
                </Link>
              </li>
              <li>
                <Link to="/dora" className="hover:text-edu-600">
                  DORA Programme
                </Link>
              </li>
              <li>
                <Link to="/internships" className="hover:text-edu-600">
                  PG Internships
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform */}
          <div>
            <h3 className="font-display text-sm font-bold text-edu-900">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/institutions" className="hover:text-edu-600">
                  Partner Institutions
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-edu-600">
                  About DHIU Career Connect
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-edu-600">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-edu-600">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="font-display text-sm font-bold text-edu-900">
              University Office
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-edu-600" />
                <span>
                  Darul Huda Islamic University, Hidaya Nagar, Chemmad, Malappuram, Kerala
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-edu-600" />
                <a href="mailto:ogea@dhiu.in" className="hover:text-edu-700 hover:underline">ogea@dhiu.in</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-slate-200/80 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} DHIU Career Connect. All rights reserved.</p>
          <p>Darul Huda Islamic University — Career &amp; Academic Opportunity Platform</p>
        </div>
      </div>
    </footer>
  )
}
