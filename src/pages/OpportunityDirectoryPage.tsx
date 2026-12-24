import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Filter,
  Globe2,
  LayoutGrid,
  List,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import {
  DEFAULT_EXCHANGE_CONFIG,
  DEFAULT_TRAINING_CONFIG,
  getTrainingProgrammes,
  loadProgrammeConfig,
  type ExchangeFormConfig,
  type ProgrammeConfigRecord,
  type TrainingFormConfig,
} from '../data/programmeFormsData'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import { listMyDocuments, type UserDocument } from '../services/documents/documentService'
import {
  fetchPublishedOpportunities,
  getCachedPublishedOpportunities,
} from '../services/opportunities/opportunityService'
import { OpportunityCard } from '../components/opportunities/OpportunityCard'
import {
  OPPORTUNITY_ELIGIBILITY_MATRIX,
  OPPORTUNITY_TYPE_LABELS,
  ROLE_LABELS,
} from '../lib/permissions/eligibility'
import {
  DASHBOARD_VISIBILITY_EVENT,
  DEFAULT_DASHBOARD_VISIBILITY,
  isOpportunityEnabledByVisibility,
  loadDashboardVisibility,
  type DashboardVisibilityConfig,
} from '../lib/settings/dashboardVisibility'
import {
  getUnifiedCvStorageKey,
  isUnifiedCvComplete,
} from '../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../types/unifiedCv'
import type {
  ApplicantRole,
  InstitutionType,
  Opportunity,
  OpportunityType,
} from '../types/opportunity'

interface OpportunityDirectoryPageProps {
  opportunityType: OpportunityType
  title: string
  subtitle: string
  inDashboard?: boolean
}

const BADGE_COLORS = [
  'bg-edu-600 text-white',
  'bg-amber-500 text-white',
  'bg-sky-500 text-white',
  'bg-emerald-500 text-white',
]
const EMPTY_OPPORTUNITIES: Opportunity[] = []

function formatDeadline(deadline: string): string {
  if (!deadline || deadline === 'Open') return 'Open'
  const parsed = new Date(deadline)
  return Number.isNaN(parsed.getTime())
    ? deadline
    : parsed.toLocaleDateString('en-GB')
}

export function OpportunityDirectoryPage({
  opportunityType,
  title,
  subtitle,
  inDashboard = false,
}: OpportunityDirectoryPageProps) {
  const { session, role, isZahrawiyya } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null)
  const [visibility, setVisibility] = useState<DashboardVisibilityConfig>(
    DEFAULT_DASHBOARD_VISIBILITY,
  )
  const [myDocs, setMyDocs] = useState<UserDocument[]>([])
  const documentsLoadedFor = useRef<string | null>(null)
  const [selectedDocId, setSelectedDocId] = useState('')
  const [coverLetter, setCoverLetter] = useState('')
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState('')
  const [applySuccess, setApplySuccess] = useState('')
  const [exchangeCfg, setExchangeCfg] = useState<ProgrammeConfigRecord<ExchangeFormConfig>>(
    DEFAULT_EXCHANGE_CONFIG,
  )
  const [trainingCfg, setTrainingCfg] = useState<ProgrammeConfigRecord<TrainingFormConfig>>(
    DEFAULT_TRAINING_CONFIG,
  )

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

  useEffect(() => {
    if (opportunityType === 'exchange') {
      void loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG).then(setExchangeCfg)
    } else if (opportunityType === 'dora') {
      void loadProgrammeConfig('training', DEFAULT_TRAINING_CONFIG).then(setTrainingCfg)
    }
  }, [opportunityType])

  useEffect(() => {
    const userId = session?.user.id
    if (!inDashboard || !userId || !selectedOpp?.id || documentsLoadedFor.current === userId) return
    let active = true
    void listMyDocuments().then((docs) => {
      if (!active) return
      documentsLoadedFor.current = userId
      setMyDocs(docs)
      const firstCv = docs.find((d) => d.document_type === 'cv') ?? docs[0]
      if (firstCv) setSelectedDocId(firstCv.id)
    })
    return () => { active = false }
  }, [inDashboard, session?.user.id, selectedOpp?.id])

  const isApplicantRole =
    role === 'hudawi' || role === 'degree_student' || role === 'pg_student'
  const isSelectedOppEligible = selectedOpp
    ? isApplicantRole &&
      (selectedOpp.eligibleRoles.includes(role as ApplicantRole) ||
        isOpportunityEnabledByVisibility(
          visibility,
          role,
          isZahrawiyya,
          selectedOpp.opportunityType,
        ))
    : false

  const isHudawiJobModal =
    (role === 'hudawi' || role === 'pg_student') &&
    selectedOpp?.opportunityType === 'job'
  const cvProfilePath = role === 'pg_student' ? '/pg/cv' : '/hudawi/cv'
  const hudawiCvComplete = (() => {
    if (!isHudawiJobModal || !session?.user.id) return true
    try {
      const raw = localStorage.getItem(getUnifiedCvStorageKey(session.user.id))
      return isUnifiedCvComplete(raw ? (JSON.parse(raw) as UnifiedCvProfile) : null)
    } catch {
      return false
    }
  })()

  async function handleModalApply(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !selectedOpp) return
    if (isHudawiJobModal && !hudawiCvComplete) {
      setApplyError('Please complete your CV Profile before applying for a job.')
      return
    }
    setApplying(true)
    setApplyError('')
    setApplySuccess('')
    const { error: rpcError } = await supabase.rpc('submit_application', {
      p_opportunity_id: selectedOpp.id,
      p_cover_letter: coverLetter.trim() || null,
      p_document_ids: selectedDocId ? [selectedDocId] : [],
    })
    if (rpcError) {
      setApplyError(rpcError.message)
    } else {
      setApplySuccess('Application submitted successfully! You can track it in Applications.')
      setCoverLetter('')
      void supabase.functions.invoke('send-notifications').catch(() => {})
    }
    setApplying(false)
  }
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [institutionType, setInstitutionType] = useState<InstitutionType | 'all'>('all')
  const [locationFilter, setLocationFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [workModeFilter, setWorkModeFilter] = useState<'all' | 'On-site' | 'Hybrid' | 'Residential'>('all')
  const [showFilters, setShowFilters] = useState(false)
  const [locationMenuOpen, setLocationMenuOpen] = useState(false)
  const locationMenuRef = useRef<HTMLDivElement>(null)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        locationMenuRef.current &&
        !locationMenuRef.current.contains(e.target as Node)
      ) {
        setLocationMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])
  const [loadedOpportunities, setLoadedOpportunities] = useState<{ type: OpportunityType; data: Opportunity[] } | null>(null)
  const cachedOpportunities = getCachedPublishedOpportunities({ type: opportunityType })
  const currentResults = loadedOpportunities?.type === opportunityType ? loadedOpportunities.data : null
  const typeOpportunities = currentResults ?? cachedOpportunities ?? EMPTY_OPPORTUNITIES
  const loading = currentResults === null && cachedOpportunities === null

  useEffect(() => {
    let active = true
    void fetchPublishedOpportunities({ type: opportunityType }).then((data) => {
      if (active) {
        setLoadedOpportunities({ type: opportunityType, data })
      }
    })
    return () => {
      active = false
    }
  }, [opportunityType])

  const locations = useMemo(
    () => Array.from(new Set(typeOpportunities.map((item) => item.location))),
    [typeOpportunities],
  )

  const categories = useMemo(
    () => Array.from(new Set(typeOpportunities.map((item) => item.category))),
    [typeOpportunities],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return typeOpportunities.filter((item) => {
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.institutionName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      const matchesInstType =
        institutionType === 'all' || item.institutionType === institutionType
      const matchesLocation =
        locationFilter === 'all' || item.location === locationFilter
      const matchesCategory =
        categoryFilter === 'all' || item.category === categoryFilter
      const matchesWorkMode =
        workModeFilter === 'all' || item.workMode === workModeFilter
      return (
        matchesQuery &&
        matchesInstType &&
        matchesLocation &&
        matchesCategory &&
        matchesWorkMode
      )
    })
  }, [
    typeOpportunities,
    query,
    institutionType,
    locationFilter,
    categoryFilter,
    workModeFilter,
  ])

  const eligibleRoles = OPPORTUNITY_ELIGIBILITY_MATRIX[opportunityType]

  const commonAppCard = useMemo(() => {
    if (opportunityType === 'dora' && title === 'IDSEP') {
      return {
        to: '/idsp/apply',
        shortCode: 'DHIU',
        institution: 'Darul Huda Islamic University',
        category: 'IDSEP Application',
        title: 'Intra-Departmental Student Exchange Programme (IDSEP)',
        mode: '5-Section Application',
        location: '38 Campuses',
        roles: ['UG Student'],
        footerLeft: 'Common Application',
        isExchange: false,
      }
    }
    if (opportunityType === 'exchange') {
      return {
        to: '/exchange/apply',
        shortCode: 'OGEA',
        institution: 'OGEA · Darul Huda',
        category: 'Academic Exchange',
        title: 'Student Exchange Programme Application (IIUM, Ankara & Partners)',
        mode: '7-Section Application',
        location: 'Partner Universities',
        roles: ['UG Student', 'PG Student'],
        footerLeft: 'OGEA Application',
        isExchange: true,
      }
    }
    if (opportunityType === 'dora' && title !== 'IDSEP') {
      return {
        to: '/training-programme/apply',
        shortCode: 'OGEA',
        institution: 'OGEA · Darul Huda',
        category: 'Training Programme',
        title: 'One-Year Training Programme — Mohammed VI Institute, Morocco',
        mode: 'Residential',
        location: 'Morocco',
        roles: ['Hudawi'],
        footerLeft: 'Common Application',
        isExchange: false,
      }
    }
    return null
  }, [opportunityType, title])

  const showCommonApp = useMemo(() => {
    if (!commonAppCard) return false
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      commonAppCard.title.toLowerCase().includes(q) ||
      commonAppCard.institution.toLowerCase().includes(q) ||
      commonAppCard.category.toLowerCase().includes(q) ||
      commonAppCard.location.toLowerCase().includes(q) ||
      commonAppCard.roles.some((r) => r.toLowerCase().includes(q))
    )
  }, [commonAppCard, query])

  function clearFilters() {
    setQuery('')
    setInstitutionType('all')
    setLocationFilter('all')
    setCategoryFilter('all')
    setWorkModeFilter('all')
    setSearchParams({})
  }

  if (inDashboard) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Top White Pill Search Bar (matching reference image) */}
        <div className="flex flex-col gap-2 rounded-3xl border border-slate-100 bg-white p-2.5 shadow-sm sm:flex-row sm:items-center sm:rounded-full">
          {opportunityType !== 'exchange' && opportunityType !== 'dora' && (
            <div
              ref={locationMenuRef}
              className="relative sm:w-52 sm:border-r sm:border-slate-200"
            >
              <button
                type="button"
                onClick={() => setLocationMenuOpen((prev) => !prev)}
                aria-expanded={locationMenuOpen}
                aria-label="Filter by location"
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:text-edu-700 focus:outline-none"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-edu-600" />
                  <span className="truncate">
                    {locationFilter === 'all' ? 'All Locations' : locationFilter}
                  </span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                    locationMenuOpen ? 'rotate-180 text-edu-600' : ''
                  }`}
                />
              </button>

              {locationMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-3 w-60 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl shadow-slate-900/10">
                  <button
                    type="button"
                    onClick={() => {
                      setLocationFilter('all')
                      setLocationMenuOpen(false)
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                      locationFilter === 'all'
                        ? 'bg-edu-50 font-semibold text-edu-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>All Locations</span>
                    {locationFilter === 'all' && (
                      <Check className="h-3.5 w-3.5 text-edu-600" />
                    )}
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <div className="max-h-56 space-y-0.5 overflow-y-auto">
                    {locations.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => {
                          setLocationFilter(loc)
                          setLocationMenuOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                          locationFilter === loc
                            ? 'bg-edu-50 font-semibold text-edu-700'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{loc}</span>
                        {locationFilter === loc && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-edu-600" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-1 items-center gap-2 px-3 py-1.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search by title, institution, or ${title.toLowerCase()} keyword...`}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters(false)}
              className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white shadow-sm hover:bg-edu-700"
            >
              <Search className="h-3.5 w-3.5" />
              Find
            </button>
          </div>
        </div>

        {/* Right Slide-Over Filters Sidebar Drawer */}
        <div
          aria-hidden={!showFilters}
          className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-300 ease-out ${
            showFilters
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setShowFilters(false)}
          />
          <aside
            className={`relative z-10 flex h-full w-full max-w-sm flex-col justify-between bg-white p-6 shadow-2xl transition-transform duration-300 ease-out ${
              showFilters ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Filters
                </h2>
                <button
                  type="button"
                  onClick={() => setShowFilters(false)}
                  aria-label="Close filters"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-edu-50 text-edu-600 transition-colors hover:bg-edu-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 space-y-6">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Institution Type
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {(
                      [
                        ['institute', 'Educational Institute'],
                        ['mosque', 'Mosque'],
                        ['smf', 'SMF'],
                        ['other', 'Other'],
                      ] as const
                    ).map(([value, label]) => {
                      const active = institutionType === value
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() =>
                            setInstitutionType(active ? 'all' : value)
                          }
                          className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-edu-600 bg-edu-50 text-edu-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-edu-200 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {opportunityType !== 'exchange' && (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Work Mode
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {(['On-site', 'Hybrid', 'Residential'] as const).map(
                        (mode) => {
                          const active = workModeFilter === mode
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() =>
                                setWorkModeFilter(active ? 'all' : mode)
                              }
                              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                                active
                                  ? 'border-edu-600 bg-edu-50 text-edu-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-edu-200 hover:bg-slate-50'
                              }`}
                            >
                              {mode}
                            </button>
                          )
                        },
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-slate-100 pt-5">
              <button
                type="button"
                onClick={() => {
                  setInstitutionType('all')
                  setWorkModeFilter('all')
                  setLocationFilter('all')
                }}
                className="rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="flex-1 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-edu-700"
              >
                Show results
              </button>
            </div>
          </aside>
        </div>

        {/* Suggestions / Category Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Suggestions</span>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              categoryFilter === 'all'
                ? 'bg-edu-600 text-white'
                : 'bg-edu-50 text-edu-700 hover:bg-edu-100'
            }`}
          >
            All {title}
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                categoryFilter === cat
                  ? 'bg-edu-600 text-white'
                  : 'bg-edu-50 text-edu-700 hover:bg-edu-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Results Meta + Filters + View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="font-display text-sm font-bold text-slate-900">
            {opportunityType === 'exchange'
              ? `${exchangeCfg.config.universities.length + filtered.length} Academic Exchange Programmes`
              : opportunityType === 'dora'
                ? `${getTrainingProgrammes(trainingCfg).filter((p) => p.isOpen).length + filtered.length} Programmes`
                : opportunityType === 'job'
                  ? `${filtered.length} ${filtered.length === 1 ? 'job' : 'jobs'} found`
                  : `${filtered.length} ${title}`}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                institutionType !== 'all' || workModeFilter !== 'all'
                  ? 'border-edu-200 bg-edu-50 text-edu-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-edu-200 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
              {(institutionType !== 'all' || workModeFilter !== 'all') && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-edu-600 text-[10px] font-bold text-white">
                  {(institutionType !== 'all' ? 1 : 0) +
                    (workModeFilter !== 'all' ? 1 : 0)}
                </span>
              )}
            </button>

            <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`rounded-full p-1.5 ${
                  viewMode === 'list'
                    ? 'bg-edu-600 text-white'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`rounded-full p-1.5 ${
                  viewMode === 'grid'
                    ? 'bg-edu-600 text-white'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Cards */}
        {opportunityType === 'exchange' && (
          <div
            className={
              viewMode === 'grid'
                ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
                : 'space-y-3'
            }
          >
            {exchangeCfg.config.universities
              .filter((u) => !query.trim() || u.toLowerCase().includes(query.trim().toLowerCase()))
              .map((uni, idx) => (
                <Link
                  key={uni}
                  to={`${
                    role === 'pg_student' ? '/pg/exchange/apply' : '/student/exchange/apply'
                  }?university=${encodeURIComponent(uni)}`}
                  className="flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-5 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-500">
                          OGEA Partner University
                        </p>
                        <h2 className="mt-1 font-display text-base font-bold text-slate-900">
                          {uni}
                        </h2>
                      </div>
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-xs ${
                          BADGE_COLORS[idx % BADGE_COLORS.length]
                        }`}
                      >
                        <Globe2 className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs font-semibold text-edu-600">
                      {exchangeCfg.config.intakeTerm} · {exchangeCfg.config.duration}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {exchangeCfg.config.eligibilityNote}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-2 pt-2 text-xs">
                    <span className="rounded-full bg-edu-50 px-3 py-1 text-[11px] font-semibold text-edu-700">
                      Exchange Track
                    </span>
                    <span className="font-semibold text-edu-600">Apply Now →</span>
                  </div>
                </Link>
              ))}
          </div>
        )}

        {opportunityType === 'dora' && (
          <div
            className={
              viewMode === 'grid'
                ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
                : 'space-y-3'
            }
          >
            {getTrainingProgrammes(trainingCfg)
              .filter(
                (p) =>
                  p.isOpen &&
                  (!query.trim() ||
                    p.title.toLowerCase().includes(query.trim().toLowerCase()) ||
                    p.instructions.toLowerCase().includes(query.trim().toLowerCase())),
              )
              .map((prog, idx) => (
                <Link
                  key={prog.id}
                  to={`/hudawi/training/apply?id=${encodeURIComponent(prog.id)}`}
                  className="flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-5 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-500">
                          OGEA Training Programme
                        </p>
                        <h2 className="mt-1 font-display text-base font-bold text-slate-900">
                          {prog.title}
                        </h2>
                      </div>
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-xs ${
                          BADGE_COLORS[idx % BADGE_COLORS.length]
                        }`}
                      >
                        <Briefcase className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs font-semibold text-edu-600">
                      Intake {prog.intakeYear} · Batch 1–{prog.maxBatch}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {prog.instructions}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-2 pt-2 text-xs">
                    <span className="rounded-full bg-edu-50 px-3 py-1 text-[11px] font-semibold text-edu-700">
                      Common Application
                    </span>
                    <span className="font-semibold text-edu-600">Apply Now →</span>
                  </div>
                </Link>
              ))}
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-slate-100 bg-white p-10 text-center text-sm text-slate-500">
            Loading opportunities…
          </div>
        ) : filtered.length === 0 && opportunityType !== 'exchange' && opportunityType !== 'dora' ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <p className="font-display text-base font-bold text-slate-900">
              No matching opportunities found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your filters or check back later for new listings.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
                : 'space-y-3'
            }
          >
            {filtered.map((item, idx) =>
              viewMode === 'list' ? (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedOpp(item)
                    setApplyError('')
                    setApplySuccess('')
                  }}
                  className="flex w-full flex-col gap-4 rounded-3xl border border-slate-100 bg-white p-5 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-xs ${
                        BADGE_COLORS[idx % BADGE_COLORS.length]
                      }`}
                    >
                      <Briefcase className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p className="truncate text-xs font-medium text-slate-500">
                          {item.institutionName}
                        </p>
                        <span className="text-slate-300">·</span>
                        <p className="text-xs font-semibold text-edu-600">
                          {item.compensationOrStipend}
                        </p>
                      </div>
                      <h2 className="mt-0.5 truncate font-display text-base font-bold text-slate-900">
                        {item.title}
                      </h2>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                        {item.summary}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {item.location}
                    </span>
                    <span className="rounded-full bg-edu-50 px-3 py-1 text-[11px] font-semibold uppercase text-edu-700">
                      {item.workMode}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      View
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedOpp(item)
                    setApplyError('')
                    setApplySuccess('')
                  }}
                  className="flex w-full flex-col justify-between rounded-3xl border border-slate-100 bg-white p-5 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-500">
                          {item.institutionName}
                        </p>
                        <h2 className="mt-1 truncate font-display text-base font-bold text-slate-900">
                          {item.title}
                        </h2>
                      </div>
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-xs ${
                          BADGE_COLORS[idx % BADGE_COLORS.length]
                        }`}
                      >
                        <Briefcase className="h-4 w-4" />
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs font-semibold text-edu-600">
                      {item.compensationOrStipend}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 pt-2 text-xs">
                    <span className="rounded-full bg-edu-50 px-3 py-1 text-[11px] font-semibold uppercase text-edu-700">
                      {item.workMode}
                    </span>
                    <span className="truncate text-xs font-medium text-slate-600">
                      {item.location}
                    </span>
                  </div>
                </button>
              ),
            )}
          </div>
        )}

        {/* In-Dashboard Opportunity Detail & Apply Modal */}
        {selectedOpp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold text-edu-600">
                    {selectedOpp.institutionName} · {selectedOpp.location}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900">
                    {selectedOpp.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOpp(null)}
                  className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-4 text-sm text-slate-700">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-edu-50 px-3 py-1 font-semibold text-edu-700">
                    {selectedOpp.workMode}
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700">
                    {selectedOpp.compensationOrStipend}
                  </span>
                  {selectedOpp.deadline && (
                    <span className="rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-800">
                      Deadline: {formatDeadline(selectedOpp.deadline)}
                    </span>
                  )}
                </div>

                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600">
                  {selectedOpp.summary}
                </p>

                {selectedOpp.requirements.length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-slate-900">Requirements</p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-600">
                      {selectedOpp.requirements.map((req) => (
                        <li key={req}>{req}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedOpp.slug === 'mohammed-vi-institute-one-year-training-programme' ? (
                  <div className="rounded-2xl border border-edu-100 bg-edu-50/60 p-4">
                    <p className="text-xs text-slate-700">
                      This programme uses the official 6-section OGEA Common Application Form.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOpp(null)
                        navigate('/training-programme/apply')
                      }}
                      className="mt-3 rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
                    >
                      Open Common Application Form
                    </button>
                  </div>
                ) : !isApplicantRole ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    Signed in as <strong className="capitalize">{role?.replace('_', ' ') ?? 'guest'}</strong>. Applications are only open to eligible Hudawi, Degree, and PG student accounts.
                  </div>
                ) : !isSelectedOppEligible ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
                    <p className="font-bold">Not Eligible for Your Account Role</p>
                    <p className="mt-1 text-amber-800">
                      Your account category (<strong>{ROLE_LABELS[role as ApplicantRole]}</strong>) is not eligible for this opportunity. Eligible roles:{' '}
                      {selectedOpp.eligibleRoles.map((r) => ROLE_LABELS[r]).join(', ')}.
                    </p>
                  </div>
                ) : applySuccess ? (
                  <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{applySuccess}</span>
                  </div>
                ) : isHudawiJobModal && !hudawiCvComplete ? (
                  <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <p className="text-xs font-bold text-amber-900">
                      CV Profile Required for Job Applications
                    </p>
                    <p className="text-xs text-amber-800">
                      Please complete your CV Profile in Profile Studio before applying for this job.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOpp(null)
                        navigate(cvProfilePath)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
                    >
                      Complete CV Profile
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleModalApply} className="space-y-3 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Submit Application
                      </h3>
                      {isHudawiJobModal && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOpp(null)
                            navigate(cvProfilePath)
                          }}
                          className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          CV Profile Ready · Edit
                        </button>
                      )}
                    </div>
                    {myDocs.length > 0 && (
                      <label className="block text-xs font-semibold text-slate-700">
                        Attach Saved CV / Document
                        <select
                          value={selectedDocId}
                          onChange={(e) => setSelectedDocId(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                        >
                          <option value="">No document attached</option>
                          {myDocs.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.original_filename} ({d.document_type.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="block text-xs font-semibold text-slate-700">
                      Cover Letter / Statement (optional)
                      <textarea
                        rows={3}
                        value={coverLetter}
                        onChange={(e) => setCoverLetter(e.target.value)}
                        placeholder="Briefly explain your suitability for this opportunity..."
                        className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-xs font-normal focus:border-edu-600 focus:outline-none"
                      />
                    </label>
                    {applyError && (
                      <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
                        {applyError}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">
                        Applying as: <strong className="capitalize">{role?.replace('_', ' ')}</strong>
                      </span>
                      <button
                        type="submit"
                        disabled={applying}
                        className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                      >
                        {applying ? 'Submitting…' : 'Submit Application'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-edu-100 bg-edu-50/60 p-6 sm:p-10">
          <span className="rounded-full bg-edu-600 px-3 py-1 text-xs font-semibold text-white">
            {title === 'IDSEP'
              ? 'IDSEP'
              : title === 'Programmes'
                ? 'Training Programme'
                : OPPORTUNITY_TYPE_LABELS[opportunityType]}
          </span>

          <h1 className="mt-4 font-display text-3xl font-extrabold text-edu-900 sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            {subtitle}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold text-edu-900">Eligible to apply:</span>
            {title === 'IDSEP' ? (
              <span className="rounded-full border border-edu-200 bg-white px-2.5 py-0.5 font-medium text-edu-700">
                UG Student
              </span>
            ) : title === 'Programmes' ? (
              <span className="rounded-full border border-edu-200 bg-white px-2.5 py-0.5 font-medium text-edu-700">
                Hudawi
              </span>
            ) : (
              eligibleRoles.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-edu-200 bg-white px-2.5 py-0.5 font-medium text-edu-700"
                >
                  {ROLE_LABELS[role]}
                </span>
              ))
            )}
          </div>
        </div>

        {opportunityType === 'exchange' || opportunityType === 'dora' ? (
          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="flex flex-1 items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title, institution, or category..."
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            {query && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                title="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="mt-8 grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:grid-cols-12">
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 md:col-span-5">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title, institution, or category..."
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 md:col-span-3">
              <Filter className="h-4 w-4 shrink-0 text-slate-400" />
              <select
                value={institutionType}
                onChange={(e) =>
                  setInstitutionType(e.target.value as InstitutionType | 'all')
                }
                className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
                aria-label="Filter by institution type"
              >
                <option value="all">All Institutions</option>
                <option value="institute">Educational Institutes</option>
                <option value="mosque">Mosques</option>
                <option value="smf">SMF</option>
                <option value="other">Other Organisations</option>
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 md:col-span-3">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
                aria-label="Filter by location"
              >
                <option value="all">All Locations</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 md:col-span-1"
              title="Reset filters"
            >
              <X className="h-4 w-4" />
              <span className="md:hidden">Reset</span>
            </button>
          </div>
        )}

        <div className="mt-8">
          <p className="mb-4 text-xs font-medium text-slate-500">
            Showing {filtered.length + (showCommonApp ? 1 : 0)}{' '}
            {filtered.length + (showCommonApp ? 1 : 0) === 1
              ? 'opportunity'
              : 'opportunities'}
          </p>

          {loading && !showCommonApp ? (
            <div className="rounded-2xl border border-slate-100 p-12 text-center text-sm text-slate-500">
              Loading published opportunities…
            </div>
          ) : filtered.length === 0 && !showCommonApp ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-12 text-center">
              <p className="font-display text-base font-bold text-edu-900">
                No published opportunities yet
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Verified institutions can submit opportunities for DHIU admin approval.
              </p>
              {(query || institutionType !== 'all' || locationFilter !== 'all') && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {showCommonApp && commonAppCard && (
                <Link
                  to={commonAppCard.to}
                  className="group flex h-full flex-col justify-between rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-edu-50 text-xs font-bold text-edu-700">
                        {commonAppCard.shortCode}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-slate-700">
                          {commonAppCard.institution}
                        </p>
                        <span className="inline-block text-[11px] font-medium text-edu-600">
                          {commonAppCard.category}
                        </span>
                      </div>
                    </div>

                    <h2 className="mt-4 font-display text-base font-bold leading-snug text-edu-900 group-hover:text-edu-600">
                      {commonAppCard.title}
                    </h2>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        {commonAppCard.isExchange ? (
                          <Globe2 className="h-3.5 w-3.5" />
                        ) : (
                          <Briefcase className="h-3.5 w-3.5" />
                        )}
                        {commonAppCard.mode}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {commonAppCard.location}
                      </span>
                    </div>

                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {commonAppCard.roles.map((r) => (
                        <span
                          key={r}
                          className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-medium text-edu-700"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-400">
                    <span>{commonAppCard.footerLeft}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-edu-600">
                      Apply Now
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              )}
              {filtered.map((item) => (
                <OpportunityCard key={item.id} opportunity={item} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
