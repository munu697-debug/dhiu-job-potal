import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Search, X, type LucideIcon } from 'lucide-react'

export interface DashboardSearchItem {
  label: string
  to: string
  icon: LucideIcon
}

interface DashboardSearchProps {
  items: DashboardSearchItem[]
}

const SECTION_KEYWORDS: Record<string, string[]> = {
  Dashboard: ['home', 'overview', 'stats', 'analytics', 'summary', 'charts'],
  'Users Verifications': ['verify', 'verification', 'pending', 'approve', 'hudawi', 'student', 'dhiu id'],
  Users: ['user management', 'accounts', 'members', 'suspend', 'active', 'directory'],
  'Institution Verifications': ['institution', 'college', 'mosque', 'masjid', 'smf', 'organisation', 'excel', 'import'],
  Opportunities: ['jobs', 'internships', 'postings', 'vacancies', 'careers'],
  'Find Jobs': ['opportunities', 'careers', 'vacancies', 'work', 'apply'],
  Applications: ['status', 'submitted', 'shortlisted', 'review', 'candidates'],
  Notifications: ['alerts', 'messages', 'unread', 'updates'],
  Reports: ['export', 'pdf', 'word', 'analytics', 'download'],
  'Audit Logs': ['security', 'history', 'activity', 'logs', 'admin actions'],
  Settings: ['account', 'password', 'preferences', 'configuration'],
  'Profile Studio': ['cv', 'resume', 'portfolio', 'bio', 'skills'],
  Verification: ['profile', 'dhiu id', 'status', 'documents'],
  Profile: ['organisation', 'details', 'edit', 'about'],
  Programmes: ['dora', 'training', 'courses'],
  IDSEP: ['programme', 'application', 'student'],
  'Academic Exchange': ['exchange', 'international', 'study'],
  Institutions: ['directory', 'colleges', 'organisations'],
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  if (!q) return <span>{text}</span>

  const lowerText = text.toLowerCase()
  const lowerQ = q.toLowerCase()
  const idx = lowerText.indexOf(lowerQ)

  if (idx === -1) {
    return <span className="font-semibold text-slate-800">{text}</span>
  }

  const before = text.slice(0, idx)
  const match = text.slice(idx, idx + q.length)
  const after = text.slice(idx + q.length)

  return (
    <span>
      {before && <span className="text-slate-400">{before}</span>}
      <span className="text-slate-400">{match}</span>
      {after && <span className="font-semibold text-slate-800">{after}</span>}
    </span>
  )
}

export function DashboardSearch({ items }: DashboardSearchProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items.slice(0, 5).map((item) => ({ item, matchedKeyword: null as string | null }))

    return items
      .map((item) => {
        const labelMatch = item.label.toLowerCase().includes(q)
        const keywords = SECTION_KEYWORDS[item.label] ?? []
        const matchedKeyword = keywords.find((kw) => kw.toLowerCase().includes(q)) ?? null
        if (!labelMatch && !matchedKeyword) return null
        return { item, matchedKeyword: labelMatch ? null : matchedKeyword }
      })
      .filter((entry): entry is { item: DashboardSearchItem; matchedKeyword: string | null } => entry !== null)
  }, [items, query])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function selectItem(to: string) {
    setOpen(false)
    setQuery('')
    navigate(to)
  }

  const showDropdown = open && (query.trim().length > 0 || matches.length > 0)

  return (
    <div ref={containerRef} className="relative hidden max-w-sm flex-1 md:block">
      <div className="flex items-center gap-2.5 rounded-full bg-slate-100/90 px-4 py-2 transition-all focus-within:bg-white focus-within:shadow-sm focus-within:ring-2 focus-within:ring-edu-500/20">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActiveIndex(0)
          }}
          onKeyDown={(e) => {
            if (!showDropdown) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActiveIndex((prev) => (matches.length ? (prev + 1) % matches.length : 0))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActiveIndex((prev) =>
                matches.length ? (prev - 1 + matches.length) % matches.length : 0,
              )
            } else if (e.key === 'Enter' && matches[activeIndex]) {
              e.preventDefault()
              selectItem(matches[activeIndex].item.to)
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
          placeholder="Search sections or pages..."
          aria-label="Search dashboard sections"
          aria-expanded={showDropdown}
          className="w-full bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setActiveIndex(0)
            }}
            aria-label="Clear search"
            className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-2.5 overflow-hidden rounded-3xl bg-white p-2 shadow-xl shadow-slate-900/10"
        >
          {matches.length === 0 ? (
            <div className="px-4 py-3 text-xs text-slate-400">
              No matching section for &ldquo;{query.trim()}&rdquo;
            </div>
          ) : (
            <ul className="space-y-0.5">
              {matches.map(({ item, matchedKeyword }, index) => {
                const Icon = item.icon
                const isHighlighted = index === activeIndex
                return (
                  <li key={item.to}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectItem(item.to)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs transition-colors ${
                        isHighlighted ? 'bg-edu-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">
                          <HighlightMatch text={item.label} query={query} />
                        </span>
                        {matchedKeyword && (
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                            {matchedKeyword}
                          </span>
                        )}
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-edu-600">
                        <Icon className="h-3.5 w-3.5" />
                        <ArrowUpRight className="h-3 w-3 opacity-60" />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
