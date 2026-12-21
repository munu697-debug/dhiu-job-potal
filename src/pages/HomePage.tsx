import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Award,
  Briefcase,
  FileCheck2,
  MapPin,
  Play,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import graduateImg from '../assets/dhiu-graduate.webp'
import howItWorkImg from '../assets/how-it-work.webp'
import { ScrollReveal } from '../components/common/ScrollReveal'
import { OpportunityCard } from '../components/opportunities/OpportunityCard'
import {
  fetchApprovedInstitutions,
  fetchPublishedOpportunities,
} from '../services/opportunities/opportunityService'
import type { Institution, Opportunity } from '../types/opportunity'

const HOW_IT_WORKS_STEPS = [
  {
    title: 'Create an Account',
    description:
      'Register as a Hudawi, Degree student, PG student, or verified institution with your official details.',
    icon: Users,
  },
  {
    title: 'Complete DHIU Verification',
    description:
      'Submit your DHIU identification or institutional documents for administrator verification.',
    icon: UserCheck,
  },
  {
    title: 'Discover Eligible Opportunities',
    description:
      'Browse jobs and academic exchange programmes tailored to your verified role.',
    icon: FileCheck2,
  },
  {
    title: 'Apply & Track Status',
    description:
      'Reuse your saved CV, submit applications securely, and receive real-time status updates.',
    icon: Send,
  },
]

export function HomePage() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [selectedRoute, setSelectedRoute] = useState('/jobs')
  const [latestOpportunities, setLatestOpportunities] = useState<Opportunity[]>([])
  const [institutions, setInstitutions] = useState<Institution[]>([])

  useEffect(() => {
    let active = true
    void Promise.all([
      fetchPublishedOpportunities({ limit: 5 }),
      fetchApprovedInstitutions(6),
    ]).then(([opps, insts]) => {
      if (!active) return
      setLatestOpportunities(opps)
      setInstitutions(insts)
    })
    return () => {
      active = false
    }
  }, [])

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault()
    const params = new URLSearchParams()
    if (keyword.trim()) {
      params.set('q', keyword.trim())
    }
    const queryString = params.toString()
    navigate(queryString ? `${selectedRoute}?${queryString}` : selectedRoute)
  }

  return (
    <div className="bg-white">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden bg-white pb-16 pt-10 lg:pb-20 lg:pt-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left Column */}
            <div className="lg:col-span-7">
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
                Advance Your{' '}
                <span className="text-edu-600">Academic</span> &amp;{' '}
                Career Journey
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Connect with verified DHIU institutions, mosques, academic exchange programmes, and training programmes in one trusted platform.
              </p>

              {/* Floating Unified Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-8 flex flex-col gap-2 rounded-2xl border border-slate-100 bg-white p-2.5 shadow-xl shadow-slate-200/60 sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-2.5 px-3 py-2">
                  <Search className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="w-full">
                    <label htmlFor="hero-search" className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Search
                    </label>
                    <input
                      id="hero-search"
                      type="text"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="Title, institution, or keyword"
                      className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="hidden h-9 w-px bg-slate-200 sm:block" />

                <div className="flex flex-1 items-center gap-2.5 px-3 py-2">
                  <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="w-full">
                    <label htmlFor="hero-category" className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Programme
                    </label>
                    <select
                      id="hero-category"
                      value={selectedRoute}
                      onChange={(e) => setSelectedRoute(e.target.value)}
                      className="w-full bg-transparent text-sm font-medium text-slate-900 focus:outline-none"
                    >
                      <option value="/jobs">Find Jobs (Hudawis)</option>
                      <option value="/academic-exchange">Academic Exchange</option>
                      <option value="/dora">IDSEP</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-edu-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm shadow-edu-600/25 transition-all hover:bg-edu-700 sm:w-auto"
                >
                  <Search className="h-4 w-4" />
                  <span>Search</span>
                </button>
              </form>

              <div className="mt-8 flex flex-wrap items-center gap-6">
                <Link
                  to="/register"
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-md shadow-slate-200/40 transition-all hover:border-edu-200 hover:shadow-lg"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-edu-600 text-white">
                    <Award className="h-5 w-5" />
                  </span>
                  <div className="text-left">
                    <span className="block text-xs font-bold text-slate-900">
                      Start Your Journey
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Hudawi, Degree &amp; PG
                    </span>
                  </div>
                </Link>

                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 transition-colors hover:text-edu-600"
                >
                  <span>How it works</span>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-edu-50 text-edu-600">
                    <Play className="h-3 w-3 fill-current" />
                  </span>
                </a>
              </div>
            </div>

            {/* Right Column: DHIU Graduate Portrait + Floating Badges + Stats */}
            <div className="relative lg:col-span-5">
              <div className="relative mx-auto max-w-md">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-6 top-8 h-72 rounded-full bg-gradient-to-b from-edu-100/70 via-edu-50/50 to-transparent blur-2xl"
                />

                <div className="absolute left-2 top-16 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-edu-600 text-white shadow-lg shadow-edu-600/25 sm:left-4">
                  <Briefcase className="h-5 w-5" />
                </div>

                <div className="absolute right-2 top-24 z-10 flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3 py-2 shadow-lg shadow-slate-200/60 sm:right-0">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-edu-50 text-edu-600">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <div className="leading-tight">
                    <span className="block text-[11px] font-bold text-slate-900">
                      DHIU Verified
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Trusted Portal
                    </span>
                  </div>
                </div>

                <div className="relative z-0 flex justify-center pt-4">
                  <img
                    src={graduateImg}
                    alt="Darul Huda Islamic University graduate"
                    className="hero-image-fade h-[360px] w-auto object-contain sm:h-[410px]"
                  />
                </div>

                <div className="relative z-10 -mt-3 rounded-2xl border border-slate-100 bg-white/95 px-6 py-4 shadow-lg shadow-slate-200/50 backdrop-blur">
                  <div className="grid grid-cols-2 divide-x divide-slate-200 text-center">
                    <div className="px-2">
                      <p className="font-display text-2xl font-extrabold text-edu-600">
                        {latestOpportunities.length}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Published Opportunities
                      </p>
                    </div>
                    <div className="px-2">
                      <p className="font-display text-2xl font-extrabold text-edu-600">
                        {institutions.length}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Verified Institutions
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TRUSTED BY INSTITUTIONS STRIP */}
      <section className="border-y border-slate-100 bg-slate-50/50 py-12">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Trusted by{' '}
              <span className="inline-block rounded-lg bg-edu-600 px-3 py-0.5 text-white">
                DHIU-affiliated
              </span>{' '}
              institutions
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-xs text-slate-500 sm:text-sm">
              Verified educational institutes, mosques, SMF wings, and approved partner organisations.
            </p>
          </ScrollReveal>

          {institutions.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500">
              Verified partner institutions will appear here once approved by DHIU administrators.
            </p>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {institutions.map((inst, idx) => (
                <ScrollReveal key={inst.id} delay={idx * 60}>
                  <Link
                    to="/institutions"
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-100 bg-white px-3 py-3 text-left shadow-xs transition-all hover:border-edu-200 hover:shadow-sm"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-edu-50 text-[11px] font-bold text-edu-600">
                      {inst.shortCode}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-700">
                      {inst.name}
                    </span>
                  </Link>
                </ScrollReveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section id="how-it-works" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <ScrollReveal className="relative flex justify-center lg:col-span-5">
              <div className="relative flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-8 bottom-4 h-44 rounded-full bg-edu-100/70 blur-2xl"
                />
                <img
                  src={howItWorkImg}
                  alt="DHIU graduate preparing for career and academic opportunities"
                  className="relative z-10 h-[340px] w-auto object-contain drop-shadow-md sm:h-[400px]"
                />
              </div>
            </ScrollReveal>

            <div className="lg:col-span-7">
              <ScrollReveal>
                <span className="text-xs font-bold uppercase tracking-widest text-edu-600">
                  Simple Workflow
                </span>
                <h2 className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">
                  How It Works
                </h2>
                <p className="mt-2 text-sm text-slate-600 sm:text-base">
                  A transparent, role-verified process designed for Hudawis, Degree &amp; PG students, and partner institutions.
                </p>
              </ScrollReveal>

              <div className="mt-8 space-y-4">
                {HOW_IT_WORKS_STEPS.map((step, index) => {
                  const Icon = step.icon
                  return (
                    <ScrollReveal key={step.title} delay={index * 90}>
                      <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-xs transition-all hover:border-edu-200 hover:shadow-md">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-edu-600 text-white">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-edu-600">
                              0{index + 1}
                            </span>
                            <h3 className="font-display text-base font-bold text-slate-900">
                              {step.title}
                            </h3>
                          </div>
                          <p className="mt-1 text-sm text-slate-600">
                            {step.description}
                          </p>
                        </div>
                      </div>
                    </ScrollReveal>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. EXPLORE OPPORTUNITIES */}
      <section className="border-t border-slate-100 bg-slate-50/50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12">
            <ScrollReveal className="flex flex-col justify-between lg:col-span-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-edu-600">
                  Live Listings
                </span>
                <h2 className="mt-2 font-display text-3xl font-extrabold text-slate-900">
                  Explore Opportunities
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Browse verified opportunities across Jobs, Academic Exchange, and Training Programmes published by approved DHIU institutions.
                </p>
              </div>

              <div className="mt-6 flex items-center gap-2">
                <Link
                  to="/jobs"
                  className="inline-flex items-center gap-2 rounded-full bg-edu-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-edu-700"
                >
                  Browse Directory
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-9 xl:grid-cols-3">
              {latestOpportunities.length === 0 ? (
                <ScrollReveal className="col-span-full">
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
                    <p className="font-display text-base font-bold text-slate-900">
                      No published opportunities yet
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Approved institutions can submit opportunities for DHIU admin publication.
                    </p>
                  </div>
                </ScrollReveal>
              ) : (
                latestOpportunities.map((opp, idx) => (
                  <ScrollReveal key={opp.id} delay={idx * 80} className="h-full">
                    <OpportunityCard
                      opportunity={opp}
                      highlighted={idx === 1}
                    />
                  </ScrollReveal>
                ))
              )}

              <ScrollReveal delay={latestOpportunities.length * 80} className="h-full">
                <Link
                  to="/jobs"
                  className="flex h-full flex-col justify-between rounded-2xl border border-edu-100 bg-edu-50/70 p-6 transition-all hover:border-edu-300 hover:bg-edu-50"
                >
                  <div>
                    <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-edu-600 shadow-2xs">
                      4 Opportunity Tracks
                    </span>
                    <p className="mt-6 font-display text-3xl font-extrabold text-slate-900">
                      {latestOpportunities.length}
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-600">
                      Published opportunities across Hudawi, Degree &amp; PG tracks
                    </p>
                  </div>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-edu-600">
                    Explore all opportunities
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </section>

      {/* 5. ABOUT DHIU CAREER CONNECT */}
      <section className="border-t border-slate-100 bg-edu-600 py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <span className="text-xs font-bold uppercase tracking-widest text-edu-100">
                  About DHIU Career Connect
                </span>
                <h2 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
                  Built for Darul Huda Graduates, Students &amp; Partner Institutions
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-edu-50 sm:text-base">
                  Every user and institution on DHIU Career Connect undergoes structured verification, ensuring authentic academic exchanges, DORA fellowships, internships, and employment placements.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <Link
                  to="/about"
                  className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Learn More
                </Link>
                <Link
                  to="/register"
                  className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-edu-600 shadow-sm transition-colors hover:bg-edu-50"
                >
                  Get Started
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  )
}
