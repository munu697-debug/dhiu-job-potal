import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Briefcase,
  CheckCircle2,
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
import { fetchPublishedOpportunities } from '../services/opportunities/opportunityService'
import { OpportunityCard } from '../components/opportunities/OpportunityCard'
import {
  OPPORTUNITY_ELIGIBILITY_MATRIX,
  OPPORTUNITY_TYPE_LABELS,
  ROLE_LABELS,
} from '../lib/permissions/eligibility'
import type { InstitutionType, Opportunity, OpportunityType } from '../types/opportunity'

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

export function OpportunityDirectoryPage({
  opportunityType,
  title,
  subtitle,
  inDashboard = false,
}: OpportunityDirectoryPageProps) {
  const { session, role } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null)
  const [myDocs, setMyDocs] = useState<UserDocument[]>([])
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
    if (opportunityType === 'exchange') {
      void loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG).then(setExchangeCfg)
    } else if (opportunityType === 'dora') {
      void loadProgrammeConfig('training', DEFAULT_TRAINING_CONFIG).then(setTrainingCfg)
    }
  }, [opportunityType])

  useEffect(() => {
    if (!inDashboard || !session?.user.id) return
    void listMyDocuments().then((docs) => {
      setMyDocs(docs)
      const firstCv = docs.find((d) => d.document_type === 'cv') ?? docs[0]
      if (firstCv) setSelectedDocId(firstCv.id)
    })
  }, [inDashboard, session?.user.id])

  async function handleModalApply(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !selectedOpp) return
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [typeOpportunities, setTypeOpportunities] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void fetchPublishedOpportunities({ type: opportunityType }).then((data) => {
      if (active) {
        setTypeOpportunities(data)
        setLoading(false)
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
          {opportunityType !== 'exchange' && (
            <div className="flex items-center gap-2 px-3 py-1.5 sm:w-52 sm:border-r sm:border-slate-200">
              <MapPin className="h-4 w-4 shrink-0 text-edu-600" />
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                aria-label="Filter by location"
                className="w-full bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="all">All Locations</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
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
              onClick={() => setShowFilters((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full bg-edu-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-edu-700 hover:bg-edu-100"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
            </button>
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

        {/* Optional Extra Institution Filter Drawer */}
        {showFilters && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-2xs">
            <label className="text-xs font-semibold text-slate-600">
              Institution Type:
              <select
                value={institutionType}
                onChange={(e) =>
                  setInstitutionType(e.target.value as InstitutionType | 'all')
                }
                className="ml-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
              >
                <option value="all">All Institutions</option>
                <option value="institute">Educational Institutes</option>
                <option value="mosque">Mosques</option>
                <option value="smf">SMF</option>
                <option value="other">Other Organisations</option>
              </select>
            </label>
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Reset All
            </button>
          </div>
        )}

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

        {/* Results Meta + Work Mode + View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <p className="font-display text-sm font-bold text-slate-900">
              {opportunityType === 'exchange'
                ? `Showing ${exchangeCfg.config.universities.length + filtered.length} Academic Exchange Programmes`
                : opportunityType === 'dora'
                  ? `Showing ${getTrainingProgrammes(trainingCfg).filter((p) => p.isOpen).length + filtered.length} Programmes`
                  : `Showing ${filtered.length} ${title} Results`}
            </p>
            <p className="text-[11px] text-slate-400">
              Based on your verified eligibility
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {opportunityType !== 'exchange' &&
              (['all', 'On-site', 'Hybrid', 'Residential'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setWorkModeFilter(mode)}
                  className={`text-xs font-semibold transition-colors ${
                    workModeFilter === mode
                      ? 'text-edu-600 underline underline-offset-4'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {mode === 'all' ? 'All Modes' : mode}
                </button>
              ))}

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
            {filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedOpp(item)
                  setApplyError('')
                  setApplySuccess('')
                }}
                className="flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-5 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md"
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
            ))}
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
                      Deadline: {new Date(selectedOpp.deadline).toLocaleDateString()}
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
                ) : applySuccess ? (
                  <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{applySuccess}</span>
                  </div>
                ) : (
                  <form onSubmit={handleModalApply} className="space-y-3 border-t border-slate-100 pt-4">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Submit Application
                    </h3>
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
            {title === 'IDSP' ? 'IDSP' : OPPORTUNITY_TYPE_LABELS[opportunityType]}
          </span>

          <h1 className="mt-4 font-display text-3xl font-extrabold text-edu-900 sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            {subtitle}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold text-edu-900">Eligible to apply:</span>
            {title === 'IDSP' ? (
              <span className="rounded-full border border-edu-200 bg-white px-2.5 py-0.5 font-medium text-edu-700">
                UG Student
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

        {opportunityType === 'dora' && title === 'IDSP' && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-edu-200 bg-white p-6 shadow-xs">
            <div>
              <span className="rounded-full bg-edu-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                IDSEP Application
              </span>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                Intra-Departmental Student Exchange Programme (IDSEP)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                5-Section Common Application for DHIU UG students across 38 participating campuses.
              </p>
            </div>
            <Link
              to="/idsp/apply"
              className="rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-edu-700"
            >
              Apply for IDSEP
            </Link>
          </div>
        )}

        {opportunityType === 'exchange' && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-edu-200 bg-white p-6 shadow-xs">
            <div>
              <span className="rounded-full bg-edu-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                Academic Exchange
              </span>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                Student Exchange Programme Application (IIUM, Ankara &amp; Partners)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                7-Section OGEA Student Exchange Application for eligible DHIU UG and PG students.
              </p>
            </div>
            <Link
              to="/exchange/apply"
              className="rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-edu-700"
            >
              Apply for Exchange
            </Link>
          </div>
        )}

        {opportunityType === 'dora' && title !== 'IDSP' && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-edu-200 bg-white p-6 shadow-xs">
            <div>
              <span className="rounded-full bg-edu-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                Training Programme
              </span>
              <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                One-Year Training Programme — Mohammed VI Institute, Morocco
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Common Application for eligible DHIU Hudawi and Zahrawiyya graduates (managed by OGEA).
              </p>
            </div>
            <Link
              to="/training-programme/apply"
              className="rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-edu-700"
            >
              Apply Now (Common Application)
            </Link>
          </div>
        )}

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

        <div className="mt-8">
          <p className="mb-4 text-xs font-medium text-slate-500">
            Showing {filtered.length}{' '}
            {filtered.length === 1 ? 'opportunity' : 'opportunities'}
          </p>

          {loading ? (
            <div className="rounded-2xl border border-slate-100 p-12 text-center text-sm text-slate-500">
              Loading published opportunities…
            </div>
          ) : filtered.length === 0 ? (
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
