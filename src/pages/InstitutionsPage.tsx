import { useEffect, useState } from 'react'
import { Building2, MapPin, ShieldCheck } from 'lucide-react'
import {
  fetchApprovedInstitutions,
  getCachedApprovedInstitutions,
} from '../services/opportunities/opportunityService'
import type { Institution, InstitutionType } from '../types/opportunity'

const TYPE_LABELS: Record<InstitutionType | 'all', string> = {
  all: 'All Institutions',
  institute: 'Educational Institutes',
  mosque: 'Mosques',
  smf: 'SMF',
  other: 'Other Organisations',
}

export function InstitutionsPage() {
  const [filter, setFilter] = useState<InstitutionType | 'all'>('all')
  const [institutionsList, setInstitutionsList] = useState<Institution[]>(
    () => getCachedApprovedInstitutions() ?? [],
  )
  const [loading, setLoading] = useState(() => getCachedApprovedInstitutions() === null)

  useEffect(() => {
    let active = true
    void fetchApprovedInstitutions().then((data) => {
      if (active) {
        setInstitutionsList(data)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const institutions =
    filter === 'all'
      ? institutionsList
      : institutionsList.filter((inst) => inst.institutionType === filter)

  return (
    <div className="bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div>
          <span className="inline-block rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
            Verified Network
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-edu-900 sm:text-4xl">
            Partner Institutions
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            Educational institutions, mosques, SMF wings, and approved organisations connecting with DHIU graduates and students.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          {(Object.keys(TYPE_LABELS) as (InstitutionType | 'all')[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                filter === key
                  ? 'bg-edu-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {TYPE_LABELS[key]}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="mt-8 rounded-2xl border border-slate-100 p-10 text-center text-sm text-slate-500">
            Loading verified institutions…
          </div>
        ) : institutions.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-200 p-12 text-center">
            <p className="font-display text-base font-bold text-slate-900">
              No verified institutions published yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Approved institutions will appear here once verified by DHIU administrators.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {institutions.map((inst) => (
              <div
                key={inst.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-6 shadow-xs transition-all hover:border-edu-200 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-edu-50 font-display text-sm font-bold text-edu-700">
                      {inst.shortCode}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-semibold text-edu-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verified Partner
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-lg font-bold text-edu-900">
                    {inst.name}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {inst.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-edu-600" />
                    {inst.location}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-edu-700">
                    <Building2 className="h-3.5 w-3.5" />
                    {TYPE_LABELS[inst.institutionType]}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
